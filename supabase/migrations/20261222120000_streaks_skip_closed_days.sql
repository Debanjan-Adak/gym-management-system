-- Streaks count Monday to Friday only. Weekends, weekly closed days and holidays never break a streak and never add to it,
-- the same rule the member's own streak already follows in the app. Only the STREAK board changes; WEEK and ALL are as before.

create or replace function public.member_leaderboard(p_board text, p_limit integer default 10)
 returns table(rank integer, previous_rank integer, display_name text, value integer, is_me boolean)
 language plpgsql stable security definer set search_path to ''
as $function$
#variable_conflict use_column
declare
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
  v_week_start timestamptz := date_trunc('week', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata'; -- Monday 00:00 IST
begin
  if p_board is null or p_board not in ('STREAK', 'WEEK', 'ALL') then
    raise exception 'Unknown leaderboard: %. Use STREAK, WEEK or ALL.', coalesce(p_board, 'null') using errcode = '22023';
  end if;
  if not private.has_any_role(array['MEMBER']::public.app_role[]) then
    return;
  end if;

  return query
  with eligible as (
    select distinct s.member_user_id
      from public.subscriptions s
      join public.user_roles r on r.user_id = s.member_user_id and r.role = 'MEMBER' and r.status = 'ACTIVE'
     where s.status in ('ACTIVE', 'FROZEN') and s.plan_kind in ('GYM', 'GYM_YOGA')
  ),
  -- Visits counted for today's board (is_now) and for the earlier one: from_ts <= check_in < to_ts.
  periods (is_now, as_of, from_ts, to_ts) as (
    values
      (true, v_today,
       case p_board when 'WEEK' then v_week_start when 'STREAK' then now() - interval '400 days' else '-infinity'::timestamptz end,
       'infinity'::timestamptz),
      (false, v_today - 7,
       case p_board when 'WEEK' then v_week_start - interval '7 days' when 'STREAK' then now() - interval '407 days' else '-infinity'::timestamptz end,
       case p_board when 'WEEK' then v_week_start else now() - interval '7 days' end)
  ),
  -- The days the gym was open, numbered in order. Weekends, the gym's weekly closed days and holidays are left out, so they
  -- neither break a streak nor add to it.
  open_days as (
    select g.d, row_number() over (order by g.d)::int as idx
      from (select generate_series(v_today - 407, v_today, interval '1 day')::date as d) g
     where extract(isodow from g.d) < 6
       and not (extract(isodow from g.d)::int = any (coalesce((select closed_weekdays from public.gym_public_profile limit 1), '{}')))
       and not exists (select 1 from public.gym_closures c where c.closed_on = g.d)
  ),
  days as (
    select distinct per.is_now, per.as_of, a.member_user_id, (a.check_in at time zone 'Asia/Kolkata')::date as d
      from periods per
      join public.attendance_sessions a on a.check_in >= per.from_ts and a.check_in < per.to_ts
      join eligible e on e.member_user_id = a.member_user_id
  ),
  runs as (
    select days.is_now, days.as_of, days.member_user_id, o.idx,
           o.idx - (row_number() over (partition by days.is_now, days.member_user_id order by o.idx))::int as grp
      from days
      join open_days o on o.d = days.d
  ),
  scores as (
    -- A streak is current if the member came on the last open day before the as-of day, or later. The as-of day itself is
    -- not over yet, so missing it breaks nothing.
    select is_now, member_user_id, count(*)::int as value
      from runs
     where p_board = 'STREAK'
     group by is_now, as_of, member_user_id, grp
    having max(idx) >= (select max(o.idx) from open_days o where o.d < as_of)
    union all
    select is_now, member_user_id, count(*)::int
      from days
     where p_board <> 'STREAK'
     group by is_now, member_user_id
  ),
  ranked as (
    select is_now, member_user_id, value,
           rank() over (partition by is_now order by value desc)::int as rank
      from scores
  ),
  board as (
    select c.rank,
           b.rank as previous_rank,
           coalesce(nullif(split_part(btrim(p.full_name), ' ', 1), ''), 'Member')
             || case when position(' ' in btrim(coalesce(p.full_name, ''))) > 0
                     then ' ' || upper(left(split_part(btrim(p.full_name), ' ', 2), 1)) || '.' else '' end as display_name,
           c.value,
           c.member_user_id = (select auth.uid()) as is_me
      from ranked c
      left join ranked b on b.member_user_id = c.member_user_id and not b.is_now
      left join public.profiles p on p.id = c.member_user_id
     where c.is_now
  )
  select t.rank, t.previous_rank, t.display_name, t.value, t.is_me
    from board t
   where t.rank <= greatest(1, least(coalesce(p_limit, 10), 50)) or t.is_me
   order by t.rank, t.display_name;
end;
$function$;

create or replace function public.member_streak_leaderboard(p_limit integer default 10)
 returns table(rank integer, display_name text, streak_days integer, is_me boolean)
 language sql stable security definer set search_path to ''
as $function$
  -- The same rule and the same names as the STREAK board, so the two can never disagree.
  select l.rank, l.display_name, l.value, l.is_me from public.member_leaderboard('STREAK', p_limit) l order by l.rank, l.display_name
$function$;
