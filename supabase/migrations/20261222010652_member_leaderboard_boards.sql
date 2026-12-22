-- Member leaderboard boards: STREAK, WEEK and ALL, each with the earlier rank for up/down arrows.
-- Additive only: member_streak_leaderboard stays for the live app.
--   STREAK  current run of consecutive IST days with a visit. previous_rank = the board 7 days ago.
--   WEEK    days visited this week, Monday to Sunday IST.     previous_rank = final board of last week.
--   ALL     days visited in all stored attendance.            previous_rank = the board 7 days ago.
-- previous_rank uses only visits up to that point, but today's eligibility list. It is null if the member was not ranked.

create or replace function public.member_leaderboard(p_board text, p_limit integer default 10)
returns table (rank integer, previous_rank integer, display_name text, value integer, is_me boolean)
language plpgsql
stable
security definer
set search_path = ''
as $$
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
  days as (
    select distinct per.is_now, per.as_of, a.member_user_id, (a.check_in at time zone 'Asia/Kolkata')::date as d
      from periods per
      join public.attendance_sessions a on a.check_in >= per.from_ts and a.check_in < per.to_ts
      join eligible e on e.member_user_id = a.member_user_id
  ),
  runs as (
    select is_now, as_of, member_user_id, d,
           d - (row_number() over (partition by is_now, member_user_id order by d))::int as grp
      from days
  ),
  scores as (
    -- A streak is still current if its last visit was on the as-of day or the day before.
    select is_now, member_user_id, count(*)::int as value
      from runs
     where p_board = 'STREAK'
     group by is_now, as_of, member_user_id, grp
    having max(d) >= as_of - 1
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
$$;
revoke all on function public.member_leaderboard(text, integer) from public, anon;
grant execute on function public.member_leaderboard(text, integer) to authenticated;
