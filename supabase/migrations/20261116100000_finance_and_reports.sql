-- Finance and reports: general expenses, monthly revenue targets, and owner-only report functions.
--
-- Additive: two new tables and new functions. The only existing object touched is owner_revenue_series,
-- replaced with the same signature and columns (body copied from the live database) so that its
-- "repair_cost" column now also counts the general expenses below.
-- All amounts are INR. All dates are Indian dates (Asia/Kolkata).

-- ---------------------------------------------------------------- expenses
create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  category text not null check (char_length(btrim(category)) between 1 and 40),
  amount numeric(10,2) not null check (amount > 0),
  incurred_on date not null default ((now() at time zone 'Asia/Kolkata')::date),
  note text check (note is null or char_length(note) <= 300),
  created_by uuid references auth.users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists expenses_date_idx on public.expenses (incurred_on);

alter table public.expenses enable row level security;
create policy expenses_owner_read on public.expenses
  for select to authenticated
  using (private.has_any_role(array['OWNER']::public.app_role[]));
grant select on public.expenses to authenticated;

-- ---------------------------------------------------------------- monthly targets
create table if not exists public.finance_targets (
  month date primary key check (month = date_trunc('month', month)::date),
  revenue_target numeric(12,2) not null check (revenue_target >= 0),
  set_by uuid references auth.users (id),
  updated_at timestamptz not null default now()
);
alter table public.finance_targets enable row level security;
create policy finance_targets_owner_read on public.finance_targets
  for select to authenticated
  using (private.has_any_role(array['OWNER']::public.app_role[]));
grant select on public.finance_targets to authenticated;

-- ---------------------------------------------------------------- expense writes (owner only, audited)
create or replace function public.add_expense(p_category text, p_amount numeric, p_incurred_on date default null, p_note text default null)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_id uuid;
begin
  if not private.has_any_role(array['OWNER']::public.app_role[]) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  if p_amount is null or p_amount <= 0 then
    raise exception 'Amount must be more than zero' using errcode = '22023';
  end if;
  insert into public.expenses (category, amount, incurred_on, note, created_by)
  values (btrim(p_category), p_amount, coalesce(p_incurred_on, (now() at time zone 'Asia/Kolkata')::date), nullif(btrim(p_note), ''), v_actor)
  returning id into v_id;
  insert into public.audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
  values (v_actor, 'expense_added', 'expenses', v_id, jsonb_build_object('category', btrim(p_category), 'amount', p_amount));
  return v_id;
end;
$$;

create or replace function public.update_expense(p_expense_id uuid, p_category text, p_amount numeric, p_incurred_on date, p_note text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_old public.expenses;
begin
  if not private.has_any_role(array['OWNER']::public.app_role[]) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  if p_amount is null or p_amount <= 0 then
    raise exception 'Amount must be more than zero' using errcode = '22023';
  end if;
  select * into v_old from public.expenses where id = p_expense_id for update;
  if not found then
    raise exception 'Expense not found' using errcode = 'P0002';
  end if;
  update public.expenses
     set category = btrim(p_category), amount = p_amount, incurred_on = coalesce(p_incurred_on, incurred_on),
         note = nullif(btrim(p_note), ''), updated_at = now()
   where id = p_expense_id;
  insert into public.audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
  values (v_actor, 'expense_updated', 'expenses', p_expense_id,
          jsonb_build_object('from', jsonb_build_object('category', v_old.category, 'amount', v_old.amount, 'incurred_on', v_old.incurred_on),
                             'to', jsonb_build_object('category', btrim(p_category), 'amount', p_amount, 'incurred_on', p_incurred_on)));
end;
$$;

create or replace function public.delete_expense(p_expense_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_row public.expenses;
begin
  if not private.has_any_role(array['OWNER']::public.app_role[]) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  delete from public.expenses where id = p_expense_id returning * into v_row;
  if not found then
    raise exception 'Expense not found' using errcode = 'P0002';
  end if;
  insert into public.audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
  values (v_actor, 'expense_deleted', 'expenses', p_expense_id,
          jsonb_build_object('category', v_row.category, 'amount', v_row.amount, 'incurred_on', v_row.incurred_on));
end;
$$;

-- p_amount null removes the target for that month (earlier targets then carry forward again).
create or replace function public.set_finance_target(p_month date, p_amount numeric)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_month date := date_trunc('month', p_month)::date;
begin
  if not private.has_any_role(array['OWNER']::public.app_role[]) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  if v_month is null then
    raise exception 'Month is required' using errcode = '22023';
  end if;
  if p_amount is null then
    delete from public.finance_targets where month = v_month;
  elsif p_amount < 0 then
    raise exception 'Target cannot be negative' using errcode = '22023';
  else
    insert into public.finance_targets (month, revenue_target, set_by, updated_at)
    values (v_month, p_amount, v_actor, now())
    on conflict (month) do update set revenue_target = excluded.revenue_target, set_by = excluded.set_by, updated_at = now();
  end if;
  insert into public.audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
  values (v_actor, 'finance_target_set', 'finance_targets', null, jsonb_build_object('month', v_month, 'amount', p_amount));
end;
$$;

-- ---------------------------------------------------------------- shared sums (called only from the owner functions below)
-- Equipment side: costs entered on equipment plus repair costs on resolved issues.
create or replace function private.equipment_expense_total(p_from date, p_to date)
returns numeric
language sql stable set search_path = ''
as $$
  select coalesce((select sum(c.amount) from public.equipment_costs c where c.incurred_on between p_from and p_to), 0)
       + coalesce((select sum(i.repair_cost) from public.equipment_issues i
                   where i.repair_cost is not null and i.resolved_at is not null
                     and (i.resolved_at at time zone 'Asia/Kolkata')::date between p_from and p_to), 0);
$$;

-- Everything spent: equipment side plus general expenses.
create or replace function private.expense_total(p_from date, p_to date)
returns numeric
language sql stable set search_path = ''
as $$
  select private.equipment_expense_total(p_from, p_to)
       + coalesce((select sum(e.amount) from public.expenses e where e.incurred_on between p_from and p_to), 0);
$$;
revoke all on function private.equipment_expense_total(date, date) from public, anon, authenticated;
revoke all on function private.expense_total(date, date) from public, anon, authenticated;

-- ---------------------------------------------------------------- owner reads
create or replace function public.owner_finance_summary(p_from date, p_to date)
returns table (collected numeric, refunds numeric, equipment_expenses numeric, other_expenses numeric, net numeric, payments integer)
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_collected numeric;
  v_count integer;
  v_refunds numeric;
  v_equipment numeric;
  v_other numeric;
begin
  if not private.has_any_role(array['OWNER']::public.app_role[]) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  if p_from is null or p_to is null or p_to < p_from then
    raise exception 'Pick a valid date range' using errcode = '22023';
  end if;
  select coalesce(sum(p.amount), 0), count(*)::integer into v_collected, v_count
    from public.payments p
   where p.status = 'SUCCESS' and (p.paid_at at time zone 'Asia/Kolkata')::date between p_from and p_to;
  select coalesce(sum(r.amount), 0) into v_refunds
    from public.payment_refunds r
   where r.status = 'SUCCESS' and r.verified_at is not null
     and (r.verified_at at time zone 'Asia/Kolkata')::date between p_from and p_to;
  v_equipment := private.equipment_expense_total(p_from, p_to);
  v_other := coalesce((select sum(e.amount) from public.expenses e where e.incurred_on between p_from and p_to), 0);
  return query select v_collected, v_refunds, v_equipment, v_other, v_collected - v_refunds - v_equipment - v_other, v_count;
end;
$$;

-- Last N months (oldest first). The target is the newest target set on or before each month.
create or replace function public.owner_finance_monthly(p_months integer default 12)
returns table (month date, collected numeric, refunds numeric, expenses numeric, net numeric, target numeric)
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_this date := date_trunc('month', (now() at time zone 'Asia/Kolkata'))::date;
begin
  if not private.has_any_role(array['OWNER']::public.app_role[]) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  return query
  with b as (
    select gs::date as m, (gs + interval '1 month' - interval '1 day')::date as m_end
      from generate_series(v_this - make_interval(months => least(greatest(p_months, 1), 60) - 1), v_this, interval '1 month') gs
  ), calc as (
    select b.m,
      coalesce((select sum(p.amount) from public.payments p
                where p.status = 'SUCCESS' and (p.paid_at at time zone 'Asia/Kolkata')::date between b.m and b.m_end), 0) as c,
      coalesce((select sum(r.amount) from public.payment_refunds r
                where r.status = 'SUCCESS' and r.verified_at is not null
                  and (r.verified_at at time zone 'Asia/Kolkata')::date between b.m and b.m_end), 0) as r,
      private.expense_total(b.m, b.m_end) as e,
      (select t.revenue_target from public.finance_targets t where t.month <= b.m order by t.month desc limit 1) as t
    from b
  )
  select calc.m, calc.c, calc.r, calc.e, calc.c - calc.r - calc.e, calc.t from calc order by calc.m;
end;
$$;

-- Every expense in a range: general expenses (editable), equipment costs and repair costs (shown, edited on the equipment page).
create or replace function public.owner_expense_list(p_from date, p_to date)
returns table (source text, id uuid, category text, amount numeric, incurred_on date, note text, equipment_id uuid, equipment_name text)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not private.has_any_role(array['OWNER']::public.app_role[]) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  return query
  select * from (
    select 'EXPENSE'::text, e.id, e.category, e.amount, e.incurred_on, e.note, null::uuid, null::text
      from public.expenses e where e.incurred_on between p_from and p_to
    union all
    select 'EQUIPMENT_COST'::text, c.id, initcap(c.kind), c.amount, c.incurred_on, c.note, c.equipment_id, q.name
      from public.equipment_costs c left join public.equipment q on q.id = c.equipment_id
     where c.incurred_on between p_from and p_to
    union all
    select 'REPAIR'::text, i.id, 'Repair'::text, i.repair_cost, (i.resolved_at at time zone 'Asia/Kolkata')::date, i.title, i.equipment_id, q.name
      from public.equipment_issues i left join public.equipment q on q.id = i.equipment_id
     where i.repair_cost is not null and i.resolved_at is not null
       and (i.resolved_at at time zone 'Asia/Kolkata')::date between p_from and p_to
  ) x order by 5 desc, 4 desc;
end;
$$;

-- One day at a glance. Counts and sums only; never who.
create or replace function public.owner_daily_snapshot(p_date date default null)
returns table (day date, visits integer, members_visited integer, collected numeric, payments integer, refunds numeric, new_memberships integer, expenses numeric)
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_day date := coalesce(p_date, (now() at time zone 'Asia/Kolkata')::date);
begin
  if not private.has_any_role(array['OWNER']::public.app_role[]) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  return query select v_day,
    (select count(*) from public.attendance_sessions s where (s.check_in at time zone 'Asia/Kolkata')::date = v_day)::integer,
    (select count(distinct s.member_user_id) from public.attendance_sessions s where (s.check_in at time zone 'Asia/Kolkata')::date = v_day)::integer,
    coalesce((select sum(p.amount) from public.payments p where p.status = 'SUCCESS' and (p.paid_at at time zone 'Asia/Kolkata')::date = v_day), 0),
    (select count(*) from public.payments p where p.status = 'SUCCESS' and (p.paid_at at time zone 'Asia/Kolkata')::date = v_day)::integer,
    coalesce((select sum(r.amount) from public.payment_refunds r
              where r.status = 'SUCCESS' and r.verified_at is not null and (r.verified_at at time zone 'Asia/Kolkata')::date = v_day), 0),
    (select count(*) from public.subscriptions s
      where s.status not in ('CANCELLED', 'PENDING_PAYMENT') and (s.created_at at time zone 'Asia/Kolkata')::date = v_day)::integer,
    private.expense_total(v_day, v_day);
end;
$$;

-- Visits per day in a range (counts only).
create or replace function public.owner_attendance_daily(p_from date, p_to date)
returns table (day date, visits integer, members_visited integer)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not private.has_any_role(array['OWNER']::public.app_role[]) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 731 then
    raise exception 'Pick a valid date range (up to two years)' using errcode = '22023';
  end if;
  return query
  select d::date,
    (select count(*) from public.attendance_sessions s where (s.check_in at time zone 'Asia/Kolkata')::date = d::date)::integer,
    (select count(distinct s.member_user_id) from public.attendance_sessions s where (s.check_in at time zone 'Asia/Kolkata')::date = d::date)::integer
  from generate_series(p_from, p_to, interval '1 day') d
  order by 1;
end;
$$;

-- Month by month: members active on the 1st, active on the last day (or today), and how many of the first group were still active.
create or replace function public.owner_retention(p_months integer default 6)
returns table (month date, active_start integer, active_end integer, retained integer, retention_rate numeric)
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
  v_this date := date_trunc('month', (now() at time zone 'Asia/Kolkata'))::date;
begin
  if not private.has_any_role(array['OWNER']::public.app_role[]) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  return query
  with subs as (
    select s.member_user_id as uid, s.start_date, s.end_date
      from public.subscriptions s
     where s.status in ('ACTIVE', 'SCHEDULED', 'FROZEN', 'EXPIRED')
  ), b as (
    select gs::date as m, least((gs + interval '1 month' - interval '1 day')::date, v_today) as m_end
      from generate_series(v_this - make_interval(months => least(greatest(p_months, 1), 36) - 1), v_this, interval '1 month') gs
  ), calc as (
    select b.m,
      (select count(distinct uid) from subs where subs.start_date <= b.m and subs.end_date >= b.m)::integer as s,
      (select count(distinct uid) from subs where subs.start_date <= b.m_end and subs.end_date >= b.m_end)::integer as e,
      (select count(distinct a.uid) from subs a
        where a.start_date <= b.m and a.end_date >= b.m
          and exists (select 1 from subs z where z.uid = a.uid and z.start_date <= b.m_end and z.end_date >= b.m_end))::integer as r
    from b
  )
  select calc.m, calc.s, calc.e, calc.r, case when calc.s = 0 then null else round(calc.r::numeric * 100 / calc.s, 1) end
  from calc order by calc.m;
end;
$$;

-- New member sign-ups per period: registration forms sent, approved, and first memberships started.
create or replace function public.owner_admissions(p_grain text, p_periods integer default 12)
returns table (bucket date, registrations integer, approved integer, first_memberships integer)
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_step interval;
  v_now timestamp := (now() at time zone 'Asia/Kolkata');
begin
  if not private.has_any_role(array['OWNER']::public.app_role[]) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  if p_grain not in ('day', 'week', 'month', 'year') then
    raise exception 'Grain must be day, week, month or year' using errcode = '22023';
  end if;
  v_step := ('1 ' || p_grain)::interval;
  return query
  with firsts as (
    select s.member_user_id, min(s.start_date) as first_start
      from public.subscriptions s
     where s.status in ('ACTIVE', 'SCHEDULED', 'FROZEN', 'EXPIRED')
     group by s.member_user_id
  ), b as (
    select generate_series(date_trunc(p_grain, v_now) - (least(greatest(p_periods, 1), 120) - 1) * v_step, date_trunc(p_grain, v_now), v_step) as bk
  )
  select b.bk::date,
    (select count(*) from public.registration_requests r
      where r.registration_type = 'MEMBER' and date_trunc(p_grain, r.submitted_at at time zone 'Asia/Kolkata') = b.bk)::integer,
    (select count(*) from public.registration_requests r
      where r.registration_type = 'MEMBER' and r.status = 'APPROVED' and r.reviewed_at is not null
        and date_trunc(p_grain, r.reviewed_at at time zone 'Asia/Kolkata') = b.bk)::integer,
    (select count(*) from firsts f where date_trunc(p_grain, f.first_start::timestamp) = b.bk)::integer
  from b order by b.bk;
end;
$$;

-- Revenue series: copied from the live body; the repair_cost column now also adds general expenses.
create or replace function public.owner_revenue_series(p_grain text, p_periods integer default 12)
returns table (bucket date, revenue numeric, repair_cost numeric, payments integer)
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_step interval;
  v_now timestamp := (now() at time zone 'Asia/Kolkata');
begin
  if not private.has_any_role(array['OWNER']::public.app_role[]) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  if p_grain not in ('day', 'week', 'month', 'year') then
    raise exception 'Grain must be day, week, month or year' using errcode = '22023';
  end if;
  v_step := ('1 ' || p_grain)::interval;
  return query
  with b as (
    select generate_series(date_trunc(p_grain, v_now) - (greatest(p_periods, 1) - 1) * v_step, date_trunc(p_grain, v_now), v_step) as bk
  )
  select b.bk::date,
    coalesce((select sum(p.amount) from public.payments p
              where p.status = 'SUCCESS' and date_trunc(p_grain, p.paid_at at time zone 'Asia/Kolkata') = b.bk), 0),
    coalesce((select sum(i.repair_cost) from public.equipment_issues i
              where i.repair_cost is not null and i.resolved_at is not null
                and date_trunc(p_grain, i.resolved_at at time zone 'Asia/Kolkata') = b.bk), 0)
    + coalesce((select sum(c.amount) from public.equipment_costs c
                where date_trunc(p_grain, c.incurred_on::timestamp) = b.bk), 0)
    + coalesce((select sum(e.amount) from public.expenses e
                where date_trunc(p_grain, e.incurred_on::timestamp) = b.bk), 0),
    (select count(*) from public.payments p
      where p.status = 'SUCCESS' and date_trunc(p_grain, p.paid_at at time zone 'Asia/Kolkata') = b.bk)::integer
  from b order by b.bk;
end;
$$;

do $$
declare f text;
begin
  foreach f in array array[
    'add_expense(text, numeric, date, text)', 'update_expense(uuid, text, numeric, date, text)', 'delete_expense(uuid)',
    'set_finance_target(date, numeric)', 'owner_finance_summary(date, date)', 'owner_finance_monthly(integer)',
    'owner_expense_list(date, date)', 'owner_daily_snapshot(date)', 'owner_attendance_daily(date, date)',
    'owner_retention(integer)', 'owner_admissions(text, integer)'
  ] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated, service_role', f);
  end loop;
end $$;
