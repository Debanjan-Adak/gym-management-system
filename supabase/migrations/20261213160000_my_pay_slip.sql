-- Trainers and receptionists see their own pay slip (client request, 13 Dec 2026).
-- owner_staff_days / owner_staff_payroll stay as they are (owner only). Their maths is copied into two private
-- functions that take the person, and two new public functions call them for the signed-in user only.
-- Keep the copies in step with the owner functions if those change.

create function private.staff_days_core(p_from date, p_to date, p_user uuid)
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
  if p_to < p_from or p_to - p_from > 62 then
    raise exception 'Pick up to two months' using errcode = '22023';
  end if;

  return query
  with staff as (
    select r.user_id, min((r.created_at at time zone 'Asia/Kolkata')::date) as since from public.user_roles r
     where r.role in ('TRAINER', 'RECEPTIONIST') and (p_user is null or r.user_id = p_user)
     group by r.user_id
  ),
  days as (
    select s.user_id, g::date as d
      from staff s
      join public.staff_pay_settings sp on sp.user_id = s.user_id
     cross join lateral generate_series(greatest(p_from, s.since, sp.counting_from), p_to, interval '1 day') g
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
           (sh.user_id is not null and not private.gym_closed_on(d.d)) as sched,
           sh.start_time, sh.end_time, sh.required_minutes as req,
           (d.d::timestamp + sh.start_time) at time zone 'Asia/Kolkata' as s_at,
           (d.d::timestamp + sh.end_time) at time zone 'Asia/Kolkata' as e_at,
           o.kind as ok, o.note as onote,
           case when o.kind = 'TIMES' then o.check_in else att.fin end as fin,
           case when o.kind = 'TIMES' then o.check_out else att.lout end as lout,
           case when o.kind = 'TIMES' then false else coalesce(att.is_open, false) end as is_open,
           case when o.kind = 'TIMES' then (extract(epoch from o.check_out - o.check_in) / 60)::int else att.mins end as mins,
           ps.grace_minutes as grace, ps.count_late as c_late, ps.count_early as c_early,
           ps.count_short as c_short, ps.count_absent as c_abs, ps.absent_mode as abs_mode
      from days d
      join public.staff_pay_settings ps on ps.user_id = d.user_id
      left join public.staff_shifts sh on sh.user_id = d.user_id and sh.weekday = extract(isodow from d.d)
      left join att on att.uid = d.user_id and att.d = d.d
      left join public.staff_day_overrides o on o.user_id = d.user_id and o.work_date = d.d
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

create function private.staff_payroll_core(p_month date, p_user uuid)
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
  return query
  with d as (select * from private.staff_days_core(v_from, v_to, p_user)),
  month_days as (
    select ps.user_id, count(*)::int as wd
      from public.staff_pay_settings ps
     cross join generate_series(v_from, v_to, interval '1 day') g
      join public.staff_shifts sh on sh.user_id = ps.user_id and sh.weekday = extract(isodow from g)
     where not private.gym_closed_on(g::date) and (p_user is null or ps.user_id = p_user)
     group by ps.user_id
  ),
  agg as (
    select ps.user_id,
           coalesce(md.wd, 0) as wd,
           count(d.*) filter (where d.state in ('INSIDE', 'NO_EXIT', 'DONE') and d.scheduled)::int as present,
           count(d.*) filter (where d.is_late and d.scheduled)::int as late,
           count(d.*) filter (where d.is_early and d.scheduled)::int as early,
           count(d.*) filter (where d.is_short and d.scheduled)::int as short,
           count(d.*) filter (where d.state = 'ABSENT')::int as absent,
           count(d.*) filter (where d.state = 'EXCUSED')::int as excused,
           count(d.*) filter (where d.bad_day and d.scheduled)::int as bad
      from public.staff_pay_settings ps
      left join month_days md on md.user_id = ps.user_id
      left join d on d.user_id = ps.user_id
     where exists (select 1 from public.user_roles r where r.user_id = ps.user_id and r.role in ('TRAINER', 'RECEPTIONIST'))
       and (p_user is null or ps.user_id = p_user)
     group by ps.user_id, md.wd
  ),
  calc as (
    select a.*, ps.monthly_salary as sal, ps.cut_mode as mode, ps.cut_percent as pct, ps.flat_after_count as n,
           ps.count_absent as c_abs, ps.absent_mode as abs_mode,
           case when a.wd > 0 then ps.monthly_salary / a.wd else 0 end as dp
      from agg a join public.staff_pay_settings ps on ps.user_id = a.user_id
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
         true
    from cuts x;
end;
$$;

-- The signed-in trainer or receptionist only. No person argument: the caller is always auth.uid().
create function public.my_staff_days(p_from date, p_to date)
returns table (
  user_id uuid, work_date date, scheduled boolean, shift_start time, shift_end time, required_minutes int,
  first_in timestamptz, last_out timestamptz, worked_minutes int,
  late_minutes int, early_minutes int, short_minutes int,
  state text, is_late boolean, is_early boolean, is_short boolean, bad_day boolean,
  override_kind text, override_note text
)
language plpgsql stable security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null or not private.has_any_role(array['TRAINER','RECEPTIONIST']::public.app_role[]) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  return query select * from private.staff_days_core(p_from, p_to, (select auth.uid()));
end;
$$;

create function public.my_pay_slip(p_month date)
returns table (
  user_id uuid, monthly_salary numeric, cut_mode text, cut_percent numeric, flat_after_count int,
  working_days int, days_present int, late_days int, early_days int, short_days int, absent_days int, excused_days int,
  bad_days int, day_pay numeric, absent_cut numeric, bad_day_cut numeric, total_cut numeric, net_pay numeric, has_settings boolean
)
language plpgsql stable security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null or not private.has_any_role(array['TRAINER','RECEPTIONIST']::public.app_role[]) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  return query select * from private.staff_payroll_core(p_month, (select auth.uid()));
end;
$$;

revoke all on function private.staff_days_core(date, date, uuid) from public, anon, authenticated;
revoke all on function private.staff_payroll_core(date, uuid) from public, anon, authenticated;
revoke all on function public.my_staff_days(date, date) from public, anon;
revoke all on function public.my_pay_slip(date) from public, anon;
grant execute on function public.my_staff_days(date, date) to authenticated;
grant execute on function public.my_pay_slip(date) to authenticated;
