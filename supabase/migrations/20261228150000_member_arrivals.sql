-- When members arrive and leave. Two new read-only functions; nothing existing is changed.
-- A visit the system closed itself has no real exit, so it counts as an arrival and never as a departure.

create function public.member_arrivals(p_from date, p_to date)
returns table (weekday integer, hour integer, came integer, went integer)
language plpgsql stable security definer set search_path to ''
as $$
begin
  if not private.has_any_role(array['OWNER', 'RECEPTIONIST']::public.app_role[]) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 366 then
    raise exception 'Pick up to one year' using errcode = '22023';
  end if;
  return query
  with visits as (
    select a.check_in at time zone 'Asia/Kolkata' as t_in,
           case when a.status = 'COMPLETED' then a.check_out at time zone 'Asia/Kolkata' end as t_out
      from public.attendance_sessions a
     where a.check_in >= (p_from::timestamp at time zone 'Asia/Kolkata')
       and a.check_in < ((p_to + 1)::timestamp at time zone 'Asia/Kolkata')
       and private.person_kind(a.member_user_id) = 'MEMBER'
  ), marks as (
    select v.t_in as t, 1 as c, 0 as w from visits v
    union all
    select v.t_out, 0, 1 from visits v where v.t_out is not null
  )
  select extract(isodow from m.t)::integer, extract(hour from m.t)::integer, sum(m.c)::integer, sum(m.w)::integer
    from marks m group by 1, 2 order by 1, 2;
end;
$$;

-- One row a member: how often they came, and the middle of their arrival, exit and stay (minutes; times are minutes after midnight).
create function public.member_timings(p_from date, p_to date)
returns table (member_user_id uuid, full_name text, avatar_path text, visits integer, usual_in integer, usual_out integer, usual_stay integer)
language plpgsql stable security definer set search_path to ''
as $$
#variable_conflict use_column
begin
  if not private.has_any_role(array['OWNER', 'RECEPTIONIST']::public.app_role[]) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 366 then
    raise exception 'Pick up to one year' using errcode = '22023';
  end if;
  return query
  with visits as (
    select a.member_user_id as uid,
           (extract(epoch from (a.check_in at time zone 'Asia/Kolkata')::time) / 60)::integer as m_in,
           case when a.status = 'COMPLETED' then (extract(epoch from (a.check_out at time zone 'Asia/Kolkata')::time) / 60)::integer end as m_out,
           case when a.status = 'COMPLETED' then (extract(epoch from a.check_out - a.check_in) / 60)::integer end as stay
      from public.attendance_sessions a
     where a.check_in >= (p_from::timestamp at time zone 'Asia/Kolkata')
       and a.check_in < ((p_to + 1)::timestamp at time zone 'Asia/Kolkata')
       and private.person_kind(a.member_user_id) = 'MEMBER'
  ), each_one as (
    select v.uid, count(*)::integer as n,
           percentile_disc(0.5) within group (order by v.m_in) as u_in,
           percentile_disc(0.5) within group (order by v.m_out) as u_out,
           percentile_disc(0.5) within group (order by v.stay) as u_stay
      from visits v group by v.uid
  )
  select e.uid, p.full_name, p.avatar_path, e.n, e.u_in, e.u_out, e.u_stay
    from each_one e join public.profiles p on p.id = e.uid
   order by e.n desc, p.full_name;
end;
$$;

revoke all on function public.member_arrivals(date, date) from public, anon;
revoke all on function public.member_timings(date, date) from public, anon;
grant execute on function public.member_arrivals(date, date) to authenticated;
grant execute on function public.member_timings(date, date) to authenticated;
