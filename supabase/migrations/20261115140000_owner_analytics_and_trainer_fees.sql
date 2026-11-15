-- Owner analytics, equipment repair cost, and trainer fee margins.
--
-- Additive only. Nothing existing is dropped or replaced.
--  1) equipment_issues.repair_cost: what a repair cost, entered by the owner; counted against revenue in the accounts view.
--  2) trainer_clients.monthly_fee: the personal-training fee a client pays for this trainer (INR per month).
--  3) trainer_settings: the owner's percentage cut of each trainer's personal-training fees.
--  4) Owner-only read functions (utilization, visit stats, revenue, membership movement, trainer stats) and
--     owner-only write functions (repair cost, trainer margin, client fee). Each checks the OWNER role inside,
--     is SECURITY DEFINER with an empty search_path, and executes for authenticated only.
-- Everything is computed in Indian time (Asia/Kolkata). Occupancy-style numbers count members only, never trainers.

alter table public.equipment_issues
  add column if not exists repair_cost numeric(10,2) check (repair_cost is null or repair_cost >= 0);

alter table public.trainer_clients
  add column if not exists monthly_fee numeric(10,2) not null default 0 check (monthly_fee >= 0);

create table if not exists public.trainer_settings (
  trainer_user_id uuid primary key references auth.users (id) on delete cascade,
  owner_margin_percent numeric(5,2) not null default 0 check (owner_margin_percent between 0 and 100),
  updated_by uuid references auth.users (id),
  updated_at timestamptz not null default now()
);
alter table public.trainer_settings enable row level security;
create policy trainer_settings_owner_read on public.trainer_settings
  for select to authenticated
  using (private.has_any_role(array['OWNER']::public.app_role[]));

-- ---------------------------------------------------------------------------------------------
-- Writes
-- ---------------------------------------------------------------------------------------------

create or replace function public.set_issue_repair_cost(p_issue_id uuid, p_cost numeric)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_old numeric;
begin
  if not private.has_any_role(array['OWNER']::public.app_role[]) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  if p_cost is not null and p_cost < 0 then
    raise exception 'Cost cannot be negative' using errcode = '22023';
  end if;
  select repair_cost into v_old from public.equipment_issues where id = p_issue_id for update;
  if not found then
    raise exception 'Issue not found' using errcode = 'P0002';
  end if;
  update public.equipment_issues set repair_cost = p_cost where id = p_issue_id;
  insert into public.audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
  values (v_actor, 'equipment_repair_cost_set', 'equipment_issues', p_issue_id,
          jsonb_build_object('from', v_old, 'to', p_cost));
end;
$$;

create or replace function public.set_trainer_margin(p_trainer_id uuid, p_percent numeric)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_old numeric;
begin
  if not private.has_any_role(array['OWNER']::public.app_role[]) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  if p_percent is null or p_percent < 0 or p_percent > 100 then
    raise exception 'Margin must be between 0 and 100' using errcode = '22023';
  end if;
  if private.person_kind(p_trainer_id) is distinct from 'TRAINER' then
    raise exception 'Not an active trainer' using errcode = 'P0002';
  end if;
  select owner_margin_percent into v_old from public.trainer_settings where trainer_user_id = p_trainer_id;
  insert into public.trainer_settings (trainer_user_id, owner_margin_percent, updated_by, updated_at)
  values (p_trainer_id, p_percent, v_actor, now())
  on conflict (trainer_user_id) do update
    set owner_margin_percent = excluded.owner_margin_percent, updated_by = excluded.updated_by, updated_at = now();
  insert into public.audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
  values (v_actor, 'trainer_margin_set', 'trainer_settings', p_trainer_id,
          jsonb_build_object('from', v_old, 'to', p_percent));
end;
$$;

create or replace function public.set_client_fee(p_trainer_client_id uuid, p_fee numeric)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_old numeric;
begin
  if not private.has_any_role(array['OWNER']::public.app_role[]) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  if p_fee is null or p_fee < 0 then
    raise exception 'Fee cannot be negative' using errcode = '22023';
  end if;
  select monthly_fee into v_old from public.trainer_clients where id = p_trainer_client_id for update;
  if not found then
    raise exception 'Trainer client link not found' using errcode = 'P0002';
  end if;
  update public.trainer_clients set monthly_fee = p_fee where id = p_trainer_client_id;
  insert into public.audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
  values (v_actor, 'trainer_client_fee_set', 'trainer_clients', p_trainer_client_id,
          jsonb_build_object('from', v_old, 'to', p_fee));
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- Reads
-- ---------------------------------------------------------------------------------------------

-- Average number of members inside during each hour of the day (Indian time), over the last p_days days.
create or replace function public.owner_utilization(p_days integer default 30)
returns table (hour integer, avg_people numeric, peak_people integer)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not private.has_any_role(array['OWNER']::public.app_role[]) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  return query
  with d as (
    select generate_series(
      ((now() at time zone 'Asia/Kolkata')::date - (greatest(p_days, 1) - 1)),
      (now() at time zone 'Asia/Kolkata')::date, interval '1 day')::date as day
  ), slots as (
    select d.day, h, ((d.day + make_interval(hours => h)) at time zone 'Asia/Kolkata') as s
    from d cross join generate_series(0, 23) as h
  ), per as (
    select sl.day, sl.h,
      coalesce(sum(extract(epoch from least(coalesce(a.check_out, now()), sl.s + interval '1 hour') - greatest(a.check_in, sl.s))) / 3600.0, 0) as people,
      count(a.id) as cnt
    from slots sl
    left join public.attendance_sessions a
      on a.check_in < sl.s + interval '1 hour'
     and coalesce(a.check_out, now()) > sl.s
     and private.person_kind(a.member_user_id) = 'MEMBER'
    group by sl.day, sl.h
  )
  select per.h::integer, round(avg(per.people)::numeric, 2), max(per.cnt)::integer
  from per group by per.h order by per.h;
end;
$$;

-- Average visit length for the whole gym. Visits the system closed after 12 hours are left out.
create or replace function public.owner_gym_avg_visit(p_days integer default 30)
returns table (avg_minutes numeric, sessions integer, visits_per_day numeric)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not private.has_any_role(array['OWNER']::public.app_role[]) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  return query
  select
    round(avg(extract(epoch from (a.check_out - a.check_in)) / 60.0) filter (where a.check_out is not null and a.status = 'COMPLETED')::numeric, 1),
    (count(*) filter (where a.check_out is not null and a.status = 'COMPLETED'))::integer,
    round((count(*)::numeric) / greatest(p_days, 1), 1)
  from public.attendance_sessions a
  where a.check_in >= now() - make_interval(days => greatest(p_days, 1))
    and private.person_kind(a.member_user_id) = 'MEMBER';
end;
$$;

-- One row per active member: how often and how long they train. Used for sorting and the multi-visit filter.
create or replace function public.owner_visit_stats(p_days integer default 30)
returns table (
  member_user_id uuid, full_name text, email text, visits integer, days_visited integer,
  total_minutes integer, avg_minutes integer, max_visits_in_day integer, multi_visit_days integer, last_visit timestamptz
)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not private.has_any_role(array['OWNER']::public.app_role[]) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  return query
  with s as (
    select a.member_user_id as uid, a.check_in,
           (a.check_in at time zone 'Asia/Kolkata')::date as day,
           extract(epoch from (coalesce(a.check_out, now()) - a.check_in)) / 60.0 as mins
    from public.attendance_sessions a
    where a.check_in >= now() - make_interval(days => greatest(p_days, 1))
  ), perday as (
    select uid, day, count(*) as c from s group by uid, day
  )
  select ur.user_id, p.full_name, p.email,
         coalesce(count(s.uid), 0)::integer,
         coalesce(count(distinct s.day), 0)::integer,
         coalesce(round(sum(s.mins)), 0)::integer,
         coalesce(round(avg(s.mins)), 0)::integer,
         coalesce((select max(pd.c) from perday pd where pd.uid = ur.user_id), 0)::integer,
         coalesce((select count(*) from perday pd where pd.uid = ur.user_id and pd.c > 1), 0)::integer,
         max(s.check_in)
  from public.user_roles ur
  left join public.profiles p on p.id = ur.user_id
  left join s on s.uid = ur.user_id
  where ur.role = 'MEMBER' and ur.status = 'ACTIVE'
  group by ur.user_id, p.full_name, p.email;
end;
$$;

-- Revenue (successful payments) and repair costs per day / week / month / year, newest period last.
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
                and date_trunc(p_grain, i.resolved_at at time zone 'Asia/Kolkata') = b.bk), 0),
    (select count(*) from public.payments p
      where p.status = 'SUCCESS' and date_trunc(p_grain, p.paid_at at time zone 'Asia/Kolkata') = b.bk)::integer
  from b order by b.bk;
end;
$$;

-- New members, renewals and churn per period. A subscription is "new" if it is the member's first, otherwise a renewal.
-- Churned = a subscription that ended in the period and was not followed by another one.
create or replace function public.owner_membership_movement(p_grain text, p_periods integer default 12)
returns table (bucket date, new_members integer, renewals integer, ended integer, churned integer, churn_rate numeric)
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_step interval;
  v_now timestamp := (now() at time zone 'Asia/Kolkata');
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
begin
  if not private.has_any_role(array['OWNER']::public.app_role[]) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  if p_grain not in ('day', 'week', 'month', 'year') then
    raise exception 'Grain must be day, week, month or year' using errcode = '22023';
  end if;
  v_step := ('1 ' || p_grain)::interval;
  return query
  with subs as (
    select s.member_user_id as uid, s.start_date, s.end_date,
           row_number() over (partition by s.member_user_id order by s.start_date, s.created_at) as rn
    from public.subscriptions s
    where s.status in ('ACTIVE', 'SCHEDULED', 'FROZEN', 'EXPIRED')
  ), b as (
    select generate_series(date_trunc(p_grain, v_now) - (greatest(p_periods, 1) - 1) * v_step, date_trunc(p_grain, v_now), v_step) as bk
  ), calc as (
    select b.bk,
      (select count(*) from subs where rn = 1 and date_trunc(p_grain, subs.start_date::timestamp) = b.bk)::integer as n,
      (select count(*) from subs where rn > 1 and date_trunc(p_grain, subs.start_date::timestamp) = b.bk)::integer as r,
      (select count(*) from subs where subs.end_date < v_today and date_trunc(p_grain, subs.end_date::timestamp) = b.bk)::integer as e,
      (select count(*) from subs
        where subs.end_date < v_today and date_trunc(p_grain, subs.end_date::timestamp) = b.bk
          and not exists (select 1 from subs nx where nx.uid = subs.uid and nx.start_date > subs.start_date))::integer as c
    from b
  )
  select calc.bk::date, calc.n, calc.r, calc.e, calc.c,
         case when calc.e = 0 then null else round(calc.c::numeric * 100 / calc.e, 1) end
  from calc order by calc.bk;
end;
$$;

-- Per trainer: clients, who still has a live plan, visits, revenue and the owner's cut of personal-training fees.
create or replace function public.owner_trainer_stats(p_days integer default 30)
returns table (
  trainer_user_id uuid, display_name text, margin_percent numeric, active_clients integer, clients_with_plan integer,
  clients_renewed integer, clients_lapsed integer, client_visits integer, avg_visits_per_client numeric,
  membership_revenue numeric, pt_fee_monthly numeric, owner_cut numeric, trainer_pay numeric
)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not private.has_any_role(array['OWNER']::public.app_role[]) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  return query
  with t as (
    select ur.user_id as uid, coalesce(tp.display_name, pr.full_name, 'Trainer') as nm,
           coalesce(ts.owner_margin_percent, 0) as margin
    from public.user_roles ur
    left join public.trainer_profiles tp on tp.user_id = ur.user_id
    left join public.profiles pr on pr.id = ur.user_id
    left join public.trainer_settings ts on ts.trainer_user_id = ur.user_id
    where ur.role = 'TRAINER' and ur.status = 'ACTIVE'
  ), c as (
    select tc.trainer_user_id as tid, tc.member_user_id as mid, tc.monthly_fee as fee,
           exists (select 1 from public.subscriptions s where s.member_user_id = tc.member_user_id
                   and s.status in ('ACTIVE', 'SCHEDULED', 'FROZEN')) as live,
           (select count(*) from public.subscriptions s where s.member_user_id = tc.member_user_id
              and s.status in ('ACTIVE', 'SCHEDULED', 'FROZEN', 'EXPIRED')) as subs_n
    from public.trainer_clients tc where tc.status = 'ACTIVE'
  ), v as (
    select c.tid, count(a.id) as visits
    from c left join public.attendance_sessions a
      on a.member_user_id = c.mid and a.check_in >= now() - make_interval(days => greatest(p_days, 1))
    group by c.tid
  ), rev as (
    select c.tid, coalesce(sum(p.amount), 0) as amt
    from c left join public.payments p
      on p.member_user_id = c.mid and p.status = 'SUCCESS' and p.paid_at >= now() - make_interval(days => greatest(p_days, 1))
    group by c.tid
  )
  select t.uid, t.nm, t.margin,
         (select count(*) from c where c.tid = t.uid)::integer,
         (select count(*) from c where c.tid = t.uid and c.live)::integer,
         (select count(*) from c where c.tid = t.uid and c.live and c.subs_n > 1)::integer,
         (select count(*) from c where c.tid = t.uid and not c.live)::integer,
         coalesce((select visits from v where v.tid = t.uid), 0)::integer,
         case when (select count(*) from c where c.tid = t.uid) = 0 then 0
              else round(coalesce((select visits from v where v.tid = t.uid), 0)::numeric / (select count(*) from c where c.tid = t.uid), 1) end,
         coalesce((select amt from rev where rev.tid = t.uid), 0),
         coalesce((select sum(fee) from c where c.tid = t.uid), 0),
         round(coalesce((select sum(fee) from c where c.tid = t.uid), 0) * t.margin / 100, 2),
         round(coalesce((select sum(fee) from c where c.tid = t.uid), 0) * (100 - t.margin) / 100, 2)
  from t order by t.nm;
end;
$$;

-- Execute rights: signed-in users only (each function rejects non-owners inside).
do $$
declare f text;
begin
  foreach f in array array[
    'set_issue_repair_cost(uuid, numeric)', 'set_trainer_margin(uuid, numeric)', 'set_client_fee(uuid, numeric)',
    'owner_utilization(integer)', 'owner_gym_avg_visit(integer)', 'owner_visit_stats(integer)',
    'owner_revenue_series(text, integer)', 'owner_membership_movement(text, integer)', 'owner_trainer_stats(integer)'
  ] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated, service_role', f);
  end loop;
end $$;
