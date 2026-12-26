-- Yoga: the Saturday and Sunday classes, how many are coming, an optional agenda for each day, and a leaderboard on streaks.

-- A yoga member says "coming" without a time (the class has its own), so the time may be left out.
alter table public.arrival_votes alter column expected_at drop not null;

-- The hourly chart counts only the people who gave a time. Same function as before, plus that one line.
create or replace function public.expected_arrivals()
returns table(hour_start timestamptz, planned_count integer)
language sql stable security definer set search_path = '' as $$
  select date_trunc('hour', v.expected_at at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata' as hour_start,
         count(*)::integer as planned_count
    from public.arrival_votes v
   where v.arrival_date = (now() at time zone 'Asia/Kolkata')::date
     and v.status = 'PLANNED'
     and v.expected_at is not null
     and private.has_any_role(array['OWNER','RECEPTIONIST','TRAINER','MEMBER']::public.app_role[])
   group by 1
   order by 1;
$$;

-- A trainer who lists yoga among their specialities.
create function private.is_yoga_trainer()
returns boolean language sql stable security definer set search_path = '' as $$
  select private.has_any_role(array['TRAINER']::public.app_role[])
     and exists (select 1 from public.trainer_profiles t, unnest(t.specializations) s
                  where t.user_id = (select auth.uid()) and s ilike '%yoga%');
$$;

-- A member whose running plan is yoga, or gym and yoga.
create function private.is_yoga_member()
returns boolean language sql stable security definer set search_path = '' as $$
  select private.has_any_role(array['MEMBER']::public.app_role[])
     and coalesce((private.current_subscription((select auth.uid()), (now() at time zone 'Asia/Kolkata')::date)).plan_kind in ('YOGA', 'GYM_YOGA'), false);
$$;
revoke all on function private.is_yoga_trainer(), private.is_yoga_member() from public, anon;
grant execute on function private.is_yoga_trainer(), private.is_yoga_member() to authenticated;

-- One agenda for a class day, shared by the yoga trainers. No row means none was written.
create table public.yoga_agendas (
  class_date date primary key check (extract(isodow from class_date) in (6, 7)),
  agenda text not null check (char_length(btrim(agenda)) between 1 and 300),
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);
create index yoga_agendas_updated_by_idx on public.yoga_agendas (updated_by);
alter table public.yoga_agendas enable row level security;
revoke all on public.yoga_agendas from anon, authenticated;
grant select on public.yoga_agendas to authenticated;
create policy yoga_agendas_read on public.yoga_agendas for select to authenticated
  using (private.is_yoga_trainer() or private.is_yoga_member() or private.has_any_role(array['OWNER','RECEPTIONIST']::public.app_role[]));

-- The next Saturday and Sunday, today included. The headcount is a number only, never names, and members do not get it.
create function public.yoga_weekend()
returns table(class_date date, closed boolean, agenda text, coming integer)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
  v_staff boolean := private.is_yoga_trainer() or private.has_any_role(array['OWNER','RECEPTIONIST']::public.app_role[]);
begin
  if not v_staff and not private.is_yoga_member() then return; end if;
  return query
  select d.day,
         extract(isodow from d.day)::int = any (coalesce((select g.closed_weekdays from public.gym_public_profile g limit 1), '{}'))
           or exists (select 1 from public.gym_closures c where c.closed_on = d.day),
         a.agenda,
         case when v_staff then (
           select count(*)::int
             from public.arrival_votes v
             cross join lateral private.current_subscription(v.member_user_id, d.day) s
            where v.arrival_date = d.day and v.status = 'PLANNED'
              -- A gym plan with classes left can take the Sunday class, as at the door (private.use_sunday_class).
              and (s.plan_kind in ('YOGA', 'GYM_YOGA')
                   or (s.plan_kind = 'GYM' and s.yoga_classes_left > 0 and extract(isodow from d.day) = 7)))
         end
    from (select v_today + i as day from generate_series(0, 6) i) d
    left join public.yoga_agendas a on a.class_date = d.day
   where extract(isodow from d.day) in (6, 7)
   order by d.day;
end;
$$;

-- Writes, changes or (empty) removes the agenda of one of those two days. Nobody is notified.
create function public.set_yoga_agenda(p_date date, p_agenda text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
  v_text text := btrim(coalesce(p_agenda, ''));
begin
  if not private.is_yoga_trainer() then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  if p_date is null or p_date not between v_today and v_today + 6 or extract(isodow from p_date) not in (6, 7) then
    raise exception 'Pick the next Saturday or Sunday' using errcode = '22023';
  end if;
  if char_length(v_text) > 300 then
    raise exception 'Keep the agenda under 300 characters' using errcode = '22023';
  end if;
  if v_text = '' then
    delete from public.yoga_agendas where class_date = p_date;
  else
    insert into public.yoga_agendas (class_date, agenda, updated_by) values (p_date, v_text, (select auth.uid()))
    on conflict (class_date) do update set agenda = excluded.agenda, updated_by = excluded.updated_by, updated_at = now();
  end if;
end;
$$;

-- Yoga streaks: class days (Saturday and Sunday) in a row, the longest run this month or ever. Closed days are left out,
-- so they neither break a run nor add to it. Only yoga and gym + yoga members are on it, and only they can open it.
create function public.yoga_leaderboard(p_board text, p_limit integer default 10)
returns table(rank integer, display_name text, value integer, is_me boolean)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
begin
  if p_board is null or p_board not in ('MONTH', 'ALL') then
    raise exception 'Unknown leaderboard: %. Use MONTH or ALL.', coalesce(p_board, 'null') using errcode = '22023';
  end if;
  if not private.is_yoga_member() then return; end if;

  return query
  with eligible as (
    select distinct s.member_user_id
      from public.subscriptions s
      join public.user_roles r on r.user_id = s.member_user_id and r.role = 'MEMBER' and r.status = 'ACTIVE'
     where s.status in ('ACTIVE', 'FROZEN') and s.plan_kind in ('YOGA', 'GYM_YOGA')
  ),
  visits as (
    select distinct a.member_user_id, (a.check_in at time zone 'Asia/Kolkata')::date as d
      from public.attendance_sessions a
      join eligible e on e.member_user_id = a.member_user_id
     where p_board = 'ALL' or a.check_in >= date_trunc('month', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata'
  ),
  class_days as (
    select g.d, row_number() over (order by g.d)::int as idx
      from (select generate_series((select min(v.d) from visits v), v_today, interval '1 day')::date as d) g
     where extract(isodow from g.d) in (6, 7)
       and not (extract(isodow from g.d)::int = any (coalesce((select closed_weekdays from public.gym_public_profile limit 1), '{}')))
       and not exists (select 1 from public.gym_closures c where c.closed_on = g.d)
  ),
  runs as (
    select v.member_user_id, c.idx - (row_number() over (partition by v.member_user_id order by c.idx))::int as grp
      from visits v join class_days c on c.d = v.d
  ),
  best as (
    select t.member_user_id, max(t.n)::int as value
      from (select member_user_id, count(*) as n from runs group by member_user_id, grp) t
     group by t.member_user_id
  ),
  board as (
    select rank() over (order by b.value desc)::int as rank,
           coalesce(nullif(split_part(btrim(p.full_name), ' ', 1), ''), 'Member')
             || case when position(' ' in btrim(coalesce(p.full_name, ''))) > 0
                     then ' ' || upper(left(split_part(btrim(p.full_name), ' ', 2), 1)) || '.' else '' end as display_name,
           b.value,
           b.member_user_id = (select auth.uid()) as is_me
      from best b left join public.profiles p on p.id = b.member_user_id
  )
  select t.rank, t.display_name, t.value, t.is_me
    from board t
   where t.rank <= greatest(1, least(coalesce(p_limit, 10), 50)) or t.is_me
   order by t.rank, t.display_name;
end;
$$;

revoke all on function public.yoga_weekend(), public.set_yoga_agenda(date, text), public.yoga_leaderboard(text, integer) from public, anon;
grant execute on function public.yoga_weekend(), public.set_yoga_agenda(date, text), public.yoga_leaderboard(text, integer) to authenticated;
