-- Personal records (member's own exercises + PR entries), streak leaderboard RPC, and a workout-completed RPC.

create table public.exercises (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid references auth.users(id) on delete cascade, -- null = shared catalogue
  name text not null check (length(btrim(name)) between 2 and 60),
  muscle_group text check (muscle_group is null or length(muscle_group) <= 30),
  unit text not null default 'WEIGHT_REPS' check (unit in ('WEIGHT_REPS', 'TIME', 'DISTANCE')),
  created_at timestamptz not null default now()
);
create unique index exercises_owner_name_key on public.exercises (coalesce(owner_user_id, '00000000-0000-0000-0000-000000000000'::uuid), lower(name));
alter table public.exercises enable row level security;
create policy exercises_select on public.exercises for select to authenticated
  using (owner_user_id is null or owner_user_id = (select auth.uid()));
create policy exercises_insert on public.exercises for insert to authenticated
  with check (owner_user_id = (select auth.uid()) and private.has_any_role(array['MEMBER']::public.app_role[]));
create policy exercises_update on public.exercises for update to authenticated
  using (owner_user_id = (select auth.uid())) with check (owner_user_id = (select auth.uid()));
create policy exercises_delete on public.exercises for delete to authenticated
  using (owner_user_id = (select auth.uid()));

create table public.exercise_prs (
  id uuid primary key default gen_random_uuid(),
  member_user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  exercise_id uuid not null references public.exercises(id) on delete cascade,
  weight_kg numeric(6,2) check (weight_kg is null or weight_kg > 0),
  reps integer check (reps is null or reps > 0),
  duration_seconds integer check (duration_seconds is null or duration_seconds > 0),
  distance_m numeric(9,2) check (distance_m is null or distance_m > 0),
  achieved_on date not null default current_date,
  note text check (note is null or length(note) <= 200),
  created_at timestamptz not null default now(),
  check (num_nonnulls(weight_kg, duration_seconds, distance_m) >= 1)
);
create index exercise_prs_member_exercise on public.exercise_prs (member_user_id, exercise_id, achieved_on desc);
alter table public.exercise_prs enable row level security;
create policy exercise_prs_select on public.exercise_prs for select to authenticated using (member_user_id = (select auth.uid()));
create policy exercise_prs_insert on public.exercise_prs for insert to authenticated
  with check (member_user_id = (select auth.uid())
    and exists (select 1 from public.exercises e where e.id = exercise_id and (e.owner_user_id is null or e.owner_user_id = (select auth.uid()))));
create policy exercise_prs_update on public.exercise_prs for update to authenticated
  using (member_user_id = (select auth.uid())) with check (member_user_id = (select auth.uid()));
create policy exercise_prs_delete on public.exercise_prs for delete to authenticated using (member_user_id = (select auth.uid()));

-- Shared starter catalogue (reference data, not member data).
insert into public.exercises (name, muscle_group, unit) values
 ('Bench press','Chest','WEIGHT_REPS'),('Incline bench press','Chest','WEIGHT_REPS'),('Dumbbell fly','Chest','WEIGHT_REPS'),
 ('Push-up','Chest','WEIGHT_REPS'),('Squat','Legs','WEIGHT_REPS'),('Front squat','Legs','WEIGHT_REPS'),('Leg press','Legs','WEIGHT_REPS'),
 ('Lunge','Legs','WEIGHT_REPS'),('Romanian deadlift','Legs','WEIGHT_REPS'),('Deadlift','Back','WEIGHT_REPS'),('Barbell row','Back','WEIGHT_REPS'),
 ('Lat pulldown','Back','WEIGHT_REPS'),('Pull-up','Back','WEIGHT_REPS'),('Seated cable row','Back','WEIGHT_REPS'),
 ('Overhead press','Shoulders','WEIGHT_REPS'),('Lateral raise','Shoulders','WEIGHT_REPS'),('Face pull','Shoulders','WEIGHT_REPS'),
 ('Barbell curl','Arms','WEIGHT_REPS'),('Hammer curl','Arms','WEIGHT_REPS'),('Triceps pushdown','Arms','WEIGHT_REPS'),('Skull crusher','Arms','WEIGHT_REPS'),
 ('Hip thrust','Glutes','WEIGHT_REPS'),('Calf raise','Legs','WEIGHT_REPS'),('Plank','Core','TIME'),('Hanging leg raise','Core','WEIGHT_REPS'),
 ('Treadmill run','Cardio','DISTANCE'),('Rowing machine','Cardio','DISTANCE'),('Cycling','Cardio','DISTANCE'),('Farmer carry','Full body','DISTANCE'),('Dead hang','Back','TIME');

-- Streak leaderboard. Gym and gym+yoga members only (solo yoga excluded). Names are shortened to first name + initial.
-- A streak is consecutive IST days with a visit; today does not break it until the day is over.
create or replace function public.member_streak_leaderboard(p_limit integer default 10)
returns table (rank integer, display_name text, streak_days integer, is_me boolean)
language sql
stable
security definer
set search_path = ''
as $$
  with caller as (select (select auth.uid()) as uid),
  eligible as (
    select distinct on (s.member_user_id) s.member_user_id
      from public.subscriptions s
      join public.user_roles r on r.user_id = s.member_user_id and r.role = 'MEMBER' and r.status = 'ACTIVE'
     where s.status in ('ACTIVE', 'FROZEN') and s.plan_kind in ('GYM', 'GYM_YOGA')
     order by s.member_user_id, s.start_date desc
  ),
  days as (
    select distinct a.member_user_id, (a.check_in at time zone 'Asia/Kolkata')::date as d
      from public.attendance_sessions a
      join eligible e on e.member_user_id = a.member_user_id
     where a.check_in >= now() - interval '400 days'
  ),
  runs as (
    select member_user_id, d, d - (row_number() over (partition by member_user_id order by d))::int as grp from days
  ),
  streaks as (
    select member_user_id, max(d) as last_day, count(*)::int as len from runs group by member_user_id, grp
  ),
  current_streaks as (
    select member_user_id, len as streak_days from streaks
     where last_day >= (now() at time zone 'Asia/Kolkata')::date - 1
  ),
  ranked as (
    select rank() over (order by c.streak_days desc)::int as rank,
           coalesce(nullif(split_part(btrim(p.full_name), ' ', 1), ''), 'Member')
             || case when position(' ' in btrim(coalesce(p.full_name, ''))) > 0
                     then ' ' || upper(left(split_part(btrim(p.full_name), ' ', 2), 1)) || '.' else '' end as display_name,
           c.streak_days,
           c.member_user_id = (select uid from caller) as is_me
      from current_streaks c
      left join public.profiles p on p.id = c.member_user_id
  )
  select rank, display_name, streak_days, is_me from ranked
   where private.has_any_role(array['MEMBER']::public.app_role[])
     and (rank <= greatest(1, least(coalesce(p_limit, 10), 50)) or is_me)
   order by rank, display_name
$$;
revoke all on function public.member_streak_leaderboard(integer) from public, anon;
grant execute on function public.member_streak_leaderboard(integer) to authenticated;

-- Member marks a trainer-sent workout as done. Stored as a CONFIRMED workout_confirmations row; responded_at is the completion time.
create or replace function public.complete_workout(p_session uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null or not exists (
    select 1 from public.workout_sessions w
     where w.id = p_session and w.member_user_id = (select auth.uid()) and w.status = 'SUBMITTED'
  ) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  if exists (select 1 from public.workout_confirmations c where c.workout_session_id = p_session) then
    raise exception 'Already answered' using errcode = '23505';
  end if;
  insert into public.workout_confirmations (workout_session_id, member_user_id, response)
  values (p_session, (select auth.uid()), 'CONFIRMED');
end;
$$;
revoke all on function public.complete_workout(uuid) from public, anon;
grant execute on function public.complete_workout(uuid) to authenticated;
