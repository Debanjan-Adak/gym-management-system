-- Yoga. Classes run on Saturday and Sunday; Sunday is yoga only.
-- * membership_plans.kind: GYM, YOGA or GYM_YOGA. A gym plan can include free yoga classes, and the owner decides per
--   plan whether unused classes carry over to the member's next plan.
-- * subscriptions keep the plan's kind, its carry-over rule and the member's free classes left (set when sold).
-- * yoga_class_events: every change to a member's free classes (granted, used on a Sunday, carried over, adjusted).
-- * registration_payments: at approval the front desk or owner records the plan and how it was paid; when the member's
--   account is created (fingerprint scan) the membership and its payment are made from it.
-- * The gym is no longer closed every Saturday and Sunday.

alter table public.membership_plans
  add column kind text not null default 'GYM' check (kind in ('GYM', 'YOGA', 'GYM_YOGA')),
  add column free_yoga_classes int not null default 0 check (free_yoga_classes between 0 and 365),
  add column carry_over_yoga boolean not null default false;

alter table public.subscriptions
  add column plan_kind text not null default 'GYM' check (plan_kind in ('GYM', 'YOGA', 'GYM_YOGA')),
  add column carry_over_yoga boolean not null default false,
  add column yoga_classes_left int not null default 0 check (yoga_classes_left >= 0);

create table public.yoga_class_events (
  id uuid primary key default gen_random_uuid(),
  member_user_id uuid not null references public.profiles(id) on delete cascade,
  subscription_id uuid references public.subscriptions(id) on delete set null,
  delta int not null,
  reason text not null check (reason in ('PLAN', 'CARRY_OVER', 'SUNDAY_ENTRY', 'ADJUST')),
  note text check (length(note) <= 200),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index yoga_class_events_member on public.yoga_class_events (member_user_id, created_at desc);

alter table public.yoga_class_events enable row level security;
create policy yoga_class_events_read on public.yoga_class_events for select to authenticated
  using (member_user_id = (select auth.uid()) or private.has_any_role(array['OWNER', 'RECEPTIONIST']::public.app_role[]));
revoke all on public.yoga_class_events from anon;
grant select on public.yoga_class_events to authenticated;

-- A new membership takes its plan's kind and free classes; a plan that carries over picks up the classes left on the
-- member's previous membership (which then drop to 0).
create function private.subscription_yoga()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_plan public.membership_plans;
  v_prev public.subscriptions;
begin
  select * into v_plan from public.membership_plans where id = new.plan_id;
  if not found then return new; end if;
  new.plan_kind := v_plan.kind;
  new.carry_over_yoga := v_plan.carry_over_yoga;
  new.yoga_classes_left := case when v_plan.kind = 'GYM' then v_plan.free_yoga_classes else 0 end;
  if v_plan.kind = 'GYM' and v_plan.carry_over_yoga then
    select * into v_prev from public.subscriptions
     where member_user_id = new.member_user_id and yoga_classes_left > 0 and carry_over_yoga
     order by end_date desc limit 1;
    if found then
      new.yoga_classes_left := new.yoga_classes_left + v_prev.yoga_classes_left;
      update public.subscriptions set yoga_classes_left = 0 where id = v_prev.id;
    end if;
  end if;
  return new;
end;
$$;
revoke all on function private.subscription_yoga() from public, anon, authenticated;
create trigger subscriptions_yoga_insert before insert on public.subscriptions
  for each row execute function private.subscription_yoga();

-- Log the grant (after insert, so the subscription id exists).
create function private.subscription_yoga_log()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.yoga_classes_left > 0 then
    insert into public.yoga_class_events (member_user_id, subscription_id, delta, reason, created_by)
    values (new.member_user_id, new.id, new.yoga_classes_left, 'PLAN', new.created_by);
  end if;
  return new;
end;
$$;
revoke all on function private.subscription_yoga_log() from public, anon, authenticated;
create trigger subscriptions_yoga_log after insert on public.subscriptions
  for each row execute function private.subscription_yoga_log();

/** The membership that decides today's door rules: active and covering the date. */
create function private.current_subscription(p_member uuid, p_day date)
returns public.subscriptions language sql stable security definer set search_path = '' as $$
  select s.* from public.subscriptions s
   where s.member_user_id = p_member and s.status = 'ACTIVE' and p_day between s.start_date and s.end_date
   order by s.end_date desc limit 1;
$$;
revoke all on function private.current_subscription(uuid, date) from public, anon, authenticated;

-- Owner or front desk: add or remove free yoga classes on a member's current membership.
create function public.staff_adjust_yoga_classes(p_member uuid, p_delta int, p_note text default null)
returns int language plpgsql security definer set search_path = '' as $$
declare
  v_sub public.subscriptions;
  v_actor uuid := (select auth.uid());
begin
  if not private.has_any_role(array['OWNER', 'RECEPTIONIST']::public.app_role[]) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  if p_delta is null or p_delta = 0 or abs(p_delta) > 100 then
    raise exception 'Enter how many classes to add or remove' using errcode = '22023';
  end if;
  v_sub := private.current_subscription(p_member, (now() at time zone 'Asia/Kolkata')::date);
  if v_sub.id is null then
    raise exception 'This member has no active membership' using errcode = '22023';
  end if;
  if v_sub.yoga_classes_left + p_delta < 0 then
    raise exception 'Only % classes left', v_sub.yoga_classes_left using errcode = '22023';
  end if;
  update public.subscriptions set yoga_classes_left = yoga_classes_left + p_delta where id = v_sub.id;
  insert into public.yoga_class_events (member_user_id, subscription_id, delta, reason, note, created_by)
  values (p_member, v_sub.id, p_delta, 'ADJUST', nullif(btrim(p_note), ''), v_actor);
  return v_sub.yoga_classes_left + p_delta;
end;
$$;
revoke all on function public.staff_adjust_yoga_classes(uuid, int, text) from public, anon;
grant execute on function public.staff_adjust_yoga_classes(uuid, int, text) to authenticated;

-- ---- Sign-up: plan and payment recorded at approval ---------------------------------------------------------------

create table public.registration_payments (
  request_id uuid primary key references public.registration_requests(id) on delete cascade,
  plan_id uuid not null references public.membership_plans(id),
  payment_method public.payment_method not null,
  reference text check (length(reference) <= 100),
  recorded_by uuid not null references public.profiles(id),
  recorded_at timestamptz not null default now(),
  subscription_id uuid references public.subscriptions(id) on delete set null
);
alter table public.registration_payments enable row level security;
create policy registration_payments_staff_read on public.registration_payments for select to authenticated
  using (private.has_any_role(array['OWNER', 'RECEPTIONIST']::public.app_role[]));
revoke all on public.registration_payments from anon;
grant select on public.registration_payments to authenticated;

-- Owner or front desk, while approving a member's sign-up: the plan (the member's choice or another) and how it was paid.
create function public.staff_record_registration_payment(p_request uuid, p_plan uuid, p_method public.payment_method, p_reference text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_req public.registration_requests;
begin
  if not private.has_any_role(array['OWNER', 'RECEPTIONIST']::public.app_role[]) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  select * into v_req from public.registration_requests where id = p_request;
  if not found or v_req.registration_type <> 'MEMBER' then
    raise exception 'Member sign-up not found' using errcode = '22023';
  end if;
  if v_req.auth_user_id is not null then
    raise exception 'This member already has an account; sell the plan from their page' using errcode = '22023';
  end if;
  if not exists (select 1 from public.membership_plans where id = p_plan and is_active) then
    raise exception 'Pick an active plan' using errcode = '22023';
  end if;
  insert into public.registration_payments (request_id, plan_id, payment_method, reference, recorded_by)
  values (p_request, p_plan, p_method, nullif(btrim(p_reference), ''), (select auth.uid()))
  on conflict (request_id) do update set plan_id = excluded.plan_id, payment_method = excluded.payment_method,
    reference = excluded.reference, recorded_by = excluded.recorded_by, recorded_at = now();
end;
$$;
revoke all on function public.staff_record_registration_payment(uuid, uuid, public.payment_method, text) from public, anon;
grant execute on function public.staff_record_registration_payment(uuid, uuid, public.payment_method, text) to authenticated;

-- When the account is created: the recorded plan becomes an active membership with its payment (as sell_membership
-- does). Any failure is only a warning so account creation never breaks; staff can then sell the plan by hand.
create function private.registration_membership()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_pay public.registration_payments;
  v_sub public.subscriptions;
begin
  select * into v_pay from public.registration_payments where request_id = new.id and subscription_id is null;
  if not found then return new; end if;
  begin
    insert into public.subscriptions (member_user_id, plan_id, start_date, discount_amount, status, notes, created_by)
    values (new.auth_user_id, v_pay.plan_id, (now() at time zone 'Asia/Kolkata')::date, 0, 'ACTIVE', 'Paid at sign-up', v_pay.recorded_by)
    returning * into v_sub;
    if v_sub.final_amount > 0 then
      insert into public.payments (subscription_id, member_user_id, amount, payment_method, status, provider_reference, idempotency_key, recorded_by, paid_at, notes)
      values (v_sub.id, new.auth_user_id, v_sub.final_amount, v_pay.payment_method, 'SUCCESS', v_pay.reference, gen_random_uuid(), v_pay.recorded_by, v_pay.recorded_at, 'Paid at sign-up');
    end if;
    update public.registration_payments set subscription_id = v_sub.id where request_id = new.id;
    insert into public.audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
    values (v_pay.recorded_by, 'membership_sold', 'subscriptions', v_sub.id,
            jsonb_build_object('member', new.auth_user_id, 'plan', v_pay.plan_id, 'start', v_sub.start_date, 'end', v_sub.end_date, 'amount', v_sub.final_amount, 'at_signup', true));
  exception when others then
    raise warning 'sign-up membership failed for request %: %', new.id, sqlerrm;
  end;
  return new;
end;
$$;
revoke all on function private.registration_membership() from public, anon, authenticated;
create trigger registration_membership_after_link
  after update of auth_user_id on public.registration_requests
  for each row when (new.auth_user_id is not null and old.auth_user_id is distinct from new.auth_user_id)
  execute function private.registration_membership();

-- Saturday and Sunday are open again (Saturday gym and yoga, Sunday yoga).
update public.gym_public_profile set closed_weekdays = '{}' where id = 1;
