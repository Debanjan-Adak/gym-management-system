-- Staff shifts, attendance and salary cuts (owner only).
--
-- * staff_shifts: entry and exit time and required hours per weekday (no row = day off).
-- * staff_pay_settings: monthly salary and the owner's cut rule per person.
-- * staff_day_overrides: the owner excuses a day (paid leave) or corrects its in/out times.
-- * owner_staff_days / owner_staff_payroll: each day judged against the shift, and the month's pay after cuts.
-- Receptionists on the fingerprint reader: see 20261212111000_staff_on_reader.sql.

-- 2. Tables --------------------------------------------------------------------------------------------------------

create table public.staff_shifts (
  user_id uuid not null references public.profiles(id) on delete cascade,
  weekday smallint not null check (weekday between 1 and 7), -- ISO: 1 = Monday ... 7 = Sunday
  start_time time not null,
  end_time time not null check (end_time > start_time),
  required_minutes int not null check (required_minutes between 0 and 1440),
  primary key (user_id, weekday)
);

create table public.staff_pay_settings (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  monthly_salary numeric(10,2) not null default 0 check (monthly_salary >= 0),
  -- DAY_PCT: each bad day cuts cut_percent of one day's pay. MONTH_PCT: each bad day cuts cut_percent of the month.
  -- FLAT_AFTER_N: more than flat_after_count bad days in the month cuts cut_percent of the month once.
  cut_mode text not null default 'DAY_PCT' check (cut_mode in ('DAY_PCT', 'MONTH_PCT', 'FLAT_AFTER_N')),
  cut_percent numeric(5,2) not null default 0 check (cut_percent between 0 and 100),
  flat_after_count int not null default 3 check (flat_after_count between 0 and 31),
  grace_minutes int not null default 10 check (grace_minutes between 0 and 240),
  count_late boolean not null default true,
  count_early boolean not null default true,
  count_short boolean not null default true,
  count_absent boolean not null default true,
  -- An absent day either loses that day's pay (FULL_DAY) or counts as one more bad day (CUT).
  absent_mode text not null default 'FULL_DAY' check (absent_mode in ('FULL_DAY', 'CUT')),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles(id) on delete set null
);

create table public.staff_day_overrides (
  user_id uuid not null references public.profiles(id) on delete cascade,
  work_date date not null,
  -- EXCUSED: paid leave, no cut. TIMES: these in/out times replace the reader's.
  kind text not null check (kind in ('EXCUSED', 'TIMES')),
  check_in timestamptz,
  check_out timestamptz,
  note text check (length(note) <= 300),
  set_by uuid references public.profiles(id) on delete set null,
  set_at timestamptz not null default now(),
  primary key (user_id, work_date),
  check (kind <> 'TIMES' or (check_in is not null and check_out is not null and check_out > check_in))
);

alter table public.staff_shifts enable row level security;
alter table public.staff_pay_settings enable row level security;
alter table public.staff_day_overrides enable row level security;

-- The owner manages everything; staff may read their own shifts.
create policy staff_shifts_owner_all on public.staff_shifts for all to authenticated
  using (private.has_any_role(array['OWNER']::public.app_role[])) with check (private.has_any_role(array['OWNER']::public.app_role[]));
create policy staff_shifts_read_own on public.staff_shifts for select to authenticated using (user_id = (select auth.uid()));
create policy staff_pay_settings_owner_all on public.staff_pay_settings for all to authenticated
  using (private.has_any_role(array['OWNER']::public.app_role[])) with check (private.has_any_role(array['OWNER']::public.app_role[]));
create policy staff_day_overrides_owner_all on public.staff_day_overrides for all to authenticated
  using (private.has_any_role(array['OWNER']::public.app_role[])) with check (private.has_any_role(array['OWNER']::public.app_role[]));

revoke all on public.staff_shifts, public.staff_pay_settings, public.staff_day_overrides from anon;
grant select, insert, update, delete on public.staff_shifts, public.staff_pay_settings, public.staff_day_overrides to authenticated;

-- 3. Judging days and the month ------------------------------------------------------------------------------------

create function public.owner_staff_days(p_from date, p_to date, p_user uuid default null)
returns table (
  user_id uuid, work_date date, scheduled boolean, shift_start time, shift_end time, required_minutes int,
  first_in timestamptz, last_out timestamptz, worked_minutes int,
  late_minutes int, early_minutes int, short_minutes int,
  state text, is_late boolean, is_early boolean, is_short boolean, bad_day boolean,
  override_kind text, override_note text
)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  if not private.has_any_role(array['OWNER']::public.app_role[]) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  if p_to < p_from or p_to - p_from > 62 then
    raise exception 'Pick up to two months' using errcode = '22023';
  end if;

  return query
  -- Days before someone joined the team are never judged.
  with staff as (
    select r.user_id, min((r.created_at at time zone 'Asia/Kolkata')::date) as since from public.user_roles r
     where r.role in ('TRAINER', 'RECEPTIONIST') and (p_user is null or r.user_id = p_user)
     group by r.user_id
  ),
  days as (
    select s.user_id, g::date as d from staff s cross join generate_series(greatest(p_from, s.since), p_to, interval '1 day') g
  ),
  att as (
    select a.member_user_id as uid, (a.check_in at time zone 'Asia/Kolkata')::date as d,
           min(a.check_in) as fin, max(a.check_out) as lout, bool_or(a.check_out is null) as is_open,
           sum(extract(epoch from (coalesce(a.check_out, least(now(), a.check_in + interval '16 hours')) - a.check_in)) / 60)::int as mins
      from public.attendance_sessions a
     where a.member_user_id in (select user_id from staff)
       and a.check_in >= (p_from::timestamp at time zone 'Asia/Kolkata') - interval '1 day'
       and a.check_in < ((p_to + 1)::timestamp at time zone 'Asia/Kolkata')
     group by 1, 2
  ),
  base as (
    select d.user_id, d.d,
           (sh.user_id is not null and not exists (select 1 from public.gym_closures c where c.closed_on = d.d)) as sched,
           sh.start_time, sh.end_time, sh.required_minutes as req,
           (d.d::timestamp + sh.start_time) at time zone 'Asia/Kolkata' as s_at,
           (d.d::timestamp + sh.end_time) at time zone 'Asia/Kolkata' as e_at,
           o.kind as ok, o.note as onote,
           case when o.kind = 'TIMES' then o.check_in else att.fin end as fin,
           case when o.kind = 'TIMES' then o.check_out else att.lout end as lout,
           case when o.kind = 'TIMES' then false else coalesce(att.is_open, false) end as is_open,
           case when o.kind = 'TIMES' then (extract(epoch from o.check_out - o.check_in) / 60)::int else att.mins end as mins,
           coalesce(ps.grace_minutes, 10) as grace,
           coalesce(ps.count_late, true) as c_late, coalesce(ps.count_early, true) as c_early,
           coalesce(ps.count_short, true) as c_short, coalesce(ps.count_absent, true) as c_abs,
           coalesce(ps.absent_mode, 'FULL_DAY') as abs_mode
      from days d
      left join public.staff_shifts sh on sh.user_id = d.user_id and sh.weekday = extract(isodow from d.d)
      left join att on att.uid = d.user_id and att.d = d.d
      left join public.staff_day_overrides o on o.user_id = d.user_id and o.work_date = d.d
      left join public.staff_pay_settings ps on ps.user_id = d.user_id
  ),
  judged as (
    select b.*,
      case
        when not b.sched then 'OFF'
        when b.ok = 'EXCUSED' then 'EXCUSED'
        when b.fin is null and (b.d > (now() at time zone 'Asia/Kolkata')::date or now() < b.e_at) then 'UPCOMING'
        when b.fin is null then 'ABSENT'
        when b.is_open and b.d = (now() at time zone 'Asia/Kolkata')::date then 'INSIDE'
        when b.is_open then 'NO_EXIT'
        else 'DONE'
      end as st
    from base b
  ),
  measured as (
    select j.*,
      case when j.st in ('INSIDE', 'NO_EXIT', 'DONE') then greatest(0, (extract(epoch from j.fin - j.s_at) / 60)::int) else 0 end as late_m,
      case when j.st = 'DONE' then greatest(0, (extract(epoch from j.e_at - j.lout) / 60)::int) else 0 end as early_m,
      case when j.st = 'DONE' then greatest(0, j.req - coalesce(j.mins, 0)) else 0 end as short_m
    from judged j
  )
  select m.user_id, m.d, m.sched, m.start_time, m.end_time, m.req,
         m.fin, m.lout, m.mins,
         m.late_m, m.early_m, m.short_m,
         m.st, m.late_m > m.grace, m.early_m > m.grace, m.short_m > m.grace,
         (m.c_late and m.late_m > m.grace) or (m.c_early and m.early_m > m.grace) or (m.c_short and m.short_m > m.grace)
           or (m.st = 'ABSENT' and m.c_abs and m.abs_mode = 'CUT'),
         m.ok, m.onote
    from measured m
   order by m.user_id, m.d;
end;
$$;

create function public.owner_staff_payroll(p_month date)
returns table (
  user_id uuid, monthly_salary numeric, cut_mode text, cut_percent numeric, flat_after_count int,
  working_days int, days_present int, late_days int, early_days int, short_days int, absent_days int, excused_days int,
  bad_days int, day_pay numeric, absent_cut numeric, bad_day_cut numeric, total_cut numeric, net_pay numeric, has_settings boolean
)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare
  v_from date := date_trunc('month', p_month)::date;
  v_to date := (date_trunc('month', p_month) + interval '1 month - 1 day')::date;
begin
  if not private.has_any_role(array['OWNER']::public.app_role[]) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  return query
  with d as (select * from public.owner_staff_days(v_from, v_to)),
  agg as (
    select d.user_id,
           count(*) filter (where d.scheduled)::int as wd,
           count(*) filter (where d.state in ('INSIDE', 'NO_EXIT', 'DONE') and d.scheduled)::int as present,
           count(*) filter (where d.is_late and d.scheduled)::int as late,
           count(*) filter (where d.is_early and d.scheduled)::int as early,
           count(*) filter (where d.is_short and d.scheduled)::int as short,
           count(*) filter (where d.state = 'ABSENT')::int as absent,
           count(*) filter (where d.state = 'EXCUSED')::int as excused,
           count(*) filter (where d.bad_day and d.scheduled)::int as bad
      from d group by d.user_id
  ),
  calc as (
    select a.*, ps.user_id is not null as has_ps,
           coalesce(ps.monthly_salary, 0) as sal, coalesce(ps.cut_mode, 'DAY_PCT') as mode, coalesce(ps.cut_percent, 0) as pct,
           coalesce(ps.flat_after_count, 3) as n, coalesce(ps.count_absent, true) as c_abs, coalesce(ps.absent_mode, 'FULL_DAY') as abs_mode,
           case when a.wd > 0 then coalesce(ps.monthly_salary, 0) / a.wd else 0 end as dp
      from agg a left join public.staff_pay_settings ps on ps.user_id = a.user_id
  ),
  cuts as (
    select c.*,
           case when c.c_abs and c.abs_mode = 'FULL_DAY' then c.absent * c.dp else 0 end as abs_cut,
           case c.mode
             when 'DAY_PCT' then c.bad * c.pct / 100 * c.dp
             when 'MONTH_PCT' then c.bad * c.pct / 100 * c.sal
             else case when c.bad > c.n then c.pct / 100 * c.sal else 0 end
           end as bad_cut
      from calc c
  )
  select x.user_id, x.sal, x.mode, x.pct, x.n,
         x.wd, x.present, x.late, x.early, x.short, x.absent, x.excused, x.bad,
         round(x.dp, 2), round(x.abs_cut, 2), round(x.bad_cut, 2),
         round(least(x.sal, x.abs_cut + x.bad_cut), 2),
         round(x.sal - least(x.sal, x.abs_cut + x.bad_cut), 2),
         x.has_ps
    from cuts x;
end;
$$;

-- Replace a person's whole week in one go. p_days: [{ weekday, start_time, end_time, required_minutes }].
create function public.owner_set_staff_week(p_user uuid, p_days jsonb)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.has_any_role(array['OWNER']::public.app_role[]) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  if not exists (select 1 from public.user_roles where user_id = p_user and role in ('TRAINER', 'RECEPTIONIST')) then
    raise exception 'Not a trainer or receptionist' using errcode = '22023';
  end if;
  delete from public.staff_shifts where user_id = p_user;
  insert into public.staff_shifts (user_id, weekday, start_time, end_time, required_minutes)
  select p_user, (x ->> 'weekday')::smallint, (x ->> 'start_time')::time, (x ->> 'end_time')::time, (x ->> 'required_minutes')::int
    from jsonb_array_elements(coalesce(p_days, '[]'::jsonb)) x;
end;
$$;

revoke all on function public.owner_staff_days(date, date, uuid) from public, anon;
revoke all on function public.owner_staff_payroll(date) from public, anon;
revoke all on function public.owner_set_staff_week(uuid, jsonb) from public, anon;
grant execute on function public.owner_staff_days(date, date, uuid) to authenticated;
grant execute on function public.owner_staff_payroll(date) to authenticated;
grant execute on function public.owner_set_staff_week(uuid, jsonb) to authenticated;
