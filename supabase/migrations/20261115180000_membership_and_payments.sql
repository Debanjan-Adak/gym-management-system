-- Iteration 3: memberships and payments (PRD MEM-2..MEM-7, PAY-1..PAY-4).
--
-- Additive. Existing tables, policies and triggers are untouched (the subscriptions BEFORE INSERT trigger that snapshots the plan
-- and computes end_date is reused as it is). New: subscription_freezes, staff functions, a daily job.
-- All functions are SECURITY DEFINER with an empty search_path, check the caller's role inside, write audit_logs, and execute
-- for authenticated only (the job function for service_role only). Staff = OWNER or RECEPTIONIST; refund verification = OWNER.

create table if not exists public.subscription_freezes (
  id uuid primary key default gen_random_uuid(),
  subscription_id uuid not null references public.subscriptions (id) on delete restrict,
  frozen_on date not null,
  scheduled_resume_on date not null,
  resumed_on date,
  days_frozen integer check (days_frozen is null or days_frozen >= 0),
  reason text check (reason is null or char_length(reason) <= 300),
  created_by uuid references auth.users (id),
  created_at timestamptz not null default now(),
  constraint freeze_window check (scheduled_resume_on > frozen_on and scheduled_resume_on <= frozen_on + 30)
);
create unique index if not exists one_open_freeze_per_subscription on public.subscription_freezes (subscription_id) where resumed_on is null;
alter table public.subscription_freezes enable row level security;
create policy subscription_freezes_staff_read on public.subscription_freezes
  for select to authenticated
  using (private.has_any_role(array['OWNER', 'RECEPTIONIST']::public.app_role[]));
grant select on public.subscription_freezes to authenticated;

-- 1) Sell or renew a membership and record the offline payment, in one transaction.
--    The new membership starts today, or right after the member's current/scheduled ones if they have any (a renewal).
create or replace function public.sell_membership(
  p_member_id uuid, p_plan_id uuid, p_start_date date, p_discount numeric, p_method public.payment_method,
  p_reference text, p_idempotency uuid, p_notes text
) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
  v_existing uuid;
  v_latest_end date;
  v_start date;
  v_status public.subscription_status;
  v_sub public.subscriptions;
begin
  if not private.has_any_role(array['OWNER', 'RECEPTIONIST']::public.app_role[]) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  if p_idempotency is null then
    raise exception 'An idempotency key is required' using errcode = '22023';
  end if;
  if coalesce(p_discount, 0) < 0 then
    raise exception 'Discount cannot be negative' using errcode = '22023';
  end if;

  select subscription_id into v_existing from public.payments where idempotency_key = p_idempotency;
  if found then
    return v_existing;
  end if;

  -- Serialise sales for one member.
  perform 1 from public.subscriptions where member_user_id = p_member_id for update;

  select max(end_date) into v_latest_end from public.subscriptions
   where member_user_id = p_member_id and status in ('ACTIVE', 'FROZEN', 'SCHEDULED');
  v_start := greatest(coalesce(p_start_date, v_today), v_today);
  if v_latest_end is not null then
    v_start := greatest(v_start, v_latest_end + 1);
  end if;
  v_status := case when v_start <= v_today then 'ACTIVE' else 'SCHEDULED' end;

  insert into public.subscriptions (member_user_id, plan_id, start_date, discount_amount, status, notes, created_by)
  values (p_member_id, p_plan_id, v_start, coalesce(p_discount, 0), v_status, nullif(btrim(p_notes), ''), v_actor)
  returning * into v_sub;

  if v_sub.final_amount > 0 then
    insert into public.payments (subscription_id, member_user_id, amount, payment_method, status, provider_reference, idempotency_key, recorded_by, paid_at, notes)
    values (v_sub.id, p_member_id, v_sub.final_amount, p_method, 'SUCCESS', nullif(btrim(p_reference), ''), p_idempotency, v_actor, now(), nullif(btrim(p_notes), ''));
  end if;

  insert into public.audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
  values (v_actor, case when v_latest_end is null then 'membership_sold' else 'membership_renewed' end, 'subscriptions', v_sub.id,
          jsonb_build_object('member', p_member_id, 'plan', p_plan_id, 'start', v_sub.start_date, 'end', v_sub.end_date, 'amount', v_sub.final_amount));

  insert into public.notifications (user_id, notification_type, title, body, data)
  values (p_member_id, 'membership', case when v_status = 'ACTIVE' then 'Your membership is active' else 'Your renewal is scheduled' end,
          v_sub.plan_name_snapshot || ' from ' || to_char(v_sub.start_date, 'DD Mon YYYY') || ' to ' || to_char(v_sub.end_date, 'DD Mon YYYY'),
          jsonb_build_object('subscription_id', v_sub.id));
  return v_sub.id;
end;
$$;

-- Shared: end an open freeze on a given date, extend the membership and anything scheduled after it by the days frozen.
create or replace function private.finish_freeze(p_subscription_id uuid, p_resume_on date)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_freeze public.subscription_freezes;
  v_days integer;
  v_member uuid;
begin
  select * into v_freeze from public.subscription_freezes where subscription_id = p_subscription_id and resumed_on is null for update;
  if not found then
    raise exception 'This membership is not frozen' using errcode = 'P0002';
  end if;
  v_days := greatest(p_resume_on - v_freeze.frozen_on, 0);
  update public.subscription_freezes set resumed_on = p_resume_on, days_frozen = v_days where id = v_freeze.id;
  update public.subscriptions set status = 'ACTIVE', end_date = end_date + v_days where id = p_subscription_id returning member_user_id into v_member;
  update public.subscriptions set start_date = start_date + v_days, end_date = end_date + v_days
   where member_user_id = v_member and status = 'SCHEDULED';
end;
$$;

create or replace function public.freeze_subscription(p_subscription_id uuid, p_resume_on date, p_reason text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
  v_status public.subscription_status;
begin
  if not private.has_any_role(array['OWNER', 'RECEPTIONIST']::public.app_role[]) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  select status into v_status from public.subscriptions where id = p_subscription_id for update;
  if not found then
    raise exception 'Membership not found' using errcode = 'P0002';
  end if;
  if v_status <> 'ACTIVE' then
    raise exception 'Only an active membership can be frozen' using errcode = '22023';
  end if;
  if p_resume_on is null or p_resume_on <= v_today or p_resume_on > v_today + 30 then
    raise exception 'A freeze lasts 1 to 30 days' using errcode = '22023';
  end if;
  insert into public.subscription_freezes (subscription_id, frozen_on, scheduled_resume_on, reason, created_by)
  values (p_subscription_id, v_today, p_resume_on, nullif(btrim(p_reason), ''), v_actor);
  update public.subscriptions set status = 'FROZEN' where id = p_subscription_id;
  insert into public.audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
  values (v_actor, 'membership_frozen', 'subscriptions', p_subscription_id, jsonb_build_object('resume_on', p_resume_on));
end;
$$;

create or replace function public.unfreeze_subscription(p_subscription_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
begin
  if not private.has_any_role(array['OWNER', 'RECEPTIONIST']::public.app_role[]) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  perform 1 from public.subscriptions where id = p_subscription_id for update;
  perform private.finish_freeze(p_subscription_id, (now() at time zone 'Asia/Kolkata')::date);
  insert into public.audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
  values (v_actor, 'membership_unfrozen', 'subscriptions', p_subscription_id, '{}'::jsonb);
end;
$$;

create or replace function public.cancel_subscription(p_subscription_id uuid, p_reason text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_status public.subscription_status;
begin
  if not private.has_any_role(array['OWNER', 'RECEPTIONIST']::public.app_role[]) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  select status into v_status from public.subscriptions where id = p_subscription_id for update;
  if not found then
    raise exception 'Membership not found' using errcode = 'P0002';
  end if;
  if v_status in ('EXPIRED', 'CANCELLED') then
    raise exception 'This membership is already finished' using errcode = '22023';
  end if;
  update public.subscription_freezes set resumed_on = (now() at time zone 'Asia/Kolkata')::date, days_frozen = 0
   where subscription_id = p_subscription_id and resumed_on is null;
  update public.subscriptions set status = 'CANCELLED', notes = coalesce(notes || E'\n', '') || 'Cancelled: ' || coalesce(nullif(btrim(p_reason), ''), 'no reason given')
   where id = p_subscription_id;
  insert into public.audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
  values (v_actor, 'membership_cancelled', 'subscriptions', p_subscription_id, jsonb_build_object('from', v_status, 'reason', p_reason));
end;
$$;

-- 2) Refunds: staff initiate, the owner verifies. Pending plus successful refunds never exceed the payment.
create or replace function public.initiate_refund(p_payment_id uuid, p_amount numeric, p_reason text, p_idempotency text)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_pay public.payments;
  v_used numeric;
  v_id uuid;
begin
  if not private.has_any_role(array['OWNER', 'RECEPTIONIST']::public.app_role[]) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  if p_idempotency is null or btrim(p_idempotency) = '' then
    raise exception 'An idempotency key is required' using errcode = '22023';
  end if;
  select id into v_id from public.payment_refunds where idempotency_key = p_idempotency;
  if found then
    return v_id;
  end if;
  select * into v_pay from public.payments where id = p_payment_id for update;
  if not found or v_pay.status <> 'SUCCESS' then
    raise exception 'Only a successful payment can be refunded' using errcode = '22023';
  end if;
  select coalesce(sum(amount), 0) into v_used from public.payment_refunds where payment_id = p_payment_id and status in ('PENDING', 'SUCCESS');
  if p_amount is null or p_amount <= 0 or v_used + p_amount > v_pay.amount then
    raise exception 'Refund is more than what is left to refund' using errcode = '22023';
  end if;
  insert into public.payment_refunds (payment_id, amount, status, reason, idempotency_key, initiated_by)
  values (p_payment_id, p_amount, 'PENDING', nullif(btrim(p_reason), ''), p_idempotency, v_actor)
  returning id into v_id;
  insert into public.audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
  values (v_actor, 'refund_initiated', 'payment_refunds', v_id, jsonb_build_object('payment', p_payment_id, 'amount', p_amount));
  return v_id;
end;
$$;

create or replace function public.verify_refund(p_refund_id uuid, p_success boolean, p_reference text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_ref public.payment_refunds;
begin
  if not private.has_any_role(array['OWNER']::public.app_role[]) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  select * into v_ref from public.payment_refunds where id = p_refund_id for update;
  if not found or v_ref.status <> 'PENDING' then
    raise exception 'This refund is not waiting for verification' using errcode = '22023';
  end if;
  update public.payment_refunds
     set status = case when p_success then 'SUCCESS' else 'FAILED' end,
         refund_reference = nullif(btrim(p_reference), ''), verified_by = v_actor, verified_at = now()
   where id = p_refund_id;
  insert into public.audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
  values (v_actor, 'refund_verified', 'payment_refunds', p_refund_id, jsonb_build_object('success', p_success, 'amount', v_ref.amount));
end;
$$;

-- 3) Staff financial summary for a date range (Indian dates): money in by method, refunds and net.
create or replace function public.staff_financial_summary(p_from date, p_to date)
returns table (payment_method text, payments integer, collected numeric, refunded numeric, net numeric)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not private.has_any_role(array['OWNER', 'RECEPTIONIST']::public.app_role[]) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  return query
  select p.payment_method::text, count(*)::integer, sum(p.amount),
         coalesce(sum((select sum(r.amount) from public.payment_refunds r where r.payment_id = p.id and r.status = 'SUCCESS')), 0),
         sum(p.amount) - coalesce(sum((select sum(r.amount) from public.payment_refunds r where r.payment_id = p.id and r.status = 'SUCCESS')), 0)
  from public.payments p
  where p.status = 'SUCCESS' and (p.paid_at at time zone 'Asia/Kolkata')::date between p_from and p_to
  group by p.payment_method
  order by 3 desc;
end;
$$;

-- 4) The daily job: end scheduled freezes, expire finished memberships, start scheduled ones, send renewal reminders.
create or replace function public.run_membership_jobs()
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
  r record;
  v_unfrozen integer := 0;
  v_expired integer;
  v_started integer;
  v_reminded integer;
begin
  for r in select subscription_id, scheduled_resume_on from public.subscription_freezes where resumed_on is null and scheduled_resume_on <= v_today loop
    perform private.finish_freeze(r.subscription_id, r.scheduled_resume_on);
    v_unfrozen := v_unfrozen + 1;
  end loop;

  update public.subscriptions set status = 'EXPIRED' where status = 'ACTIVE' and end_date < v_today;
  get diagnostics v_expired = row_count;

  update public.subscriptions s set status = 'ACTIVE'
   where s.status = 'SCHEDULED' and s.start_date <= v_today
     and not exists (select 1 from public.subscriptions c where c.member_user_id = s.member_user_id and c.status in ('ACTIVE', 'FROZEN'));
  get diagnostics v_started = row_count;

  insert into public.notifications (user_id, notification_type, title, body, data)
  select s.member_user_id, 'renewal_reminder', 'Your membership ends soon',
         s.plan_name_snapshot || ' ends on ' || to_char(s.end_date, 'DD Mon YYYY') || '. Renew at the front desk.',
         jsonb_build_object('subscription_id', s.id)
    from public.subscriptions s
   where s.status = 'ACTIVE' and s.end_date between v_today and v_today + 3
     and not exists (select 1 from public.notifications n where n.notification_type = 'renewal_reminder' and n.data ->> 'subscription_id' = s.id::text);
  get diagnostics v_reminded = row_count;

  return jsonb_build_object('unfrozen', v_unfrozen, 'expired', v_expired, 'started', v_started, 'reminded', v_reminded);
end;
$$;

do $$
declare f text;
begin
  foreach f in array array[
    'sell_membership(uuid, uuid, date, numeric, public.payment_method, text, uuid, text)', 'freeze_subscription(uuid, date, text)',
    'unfreeze_subscription(uuid)', 'cancel_subscription(uuid, text)', 'initiate_refund(uuid, numeric, text, text)',
    'verify_refund(uuid, boolean, text)', 'staff_financial_summary(date, date)'
  ] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated, service_role', f);
  end loop;
end $$;
revoke all on function public.run_membership_jobs() from public, anon, authenticated;
grant execute on function public.run_membership_jobs() to service_role;
revoke all on function private.finish_freeze(uuid, date) from public, anon, authenticated;

-- Runs at 00:05 Indian time (18:35 UTC) every day.
select cron.schedule('membership-daily', '35 18 * * *', 'select public.run_membership_jobs()');
