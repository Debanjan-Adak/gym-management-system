-- Member read helpers (DRAFT FOR REVIEW: not applied to the hosted project yet).
--
-- Why: members cannot read gym_settings, profiles or trainer_profiles under RLS, so the app cannot show
-- gym capacity, the assigned trainer's name, or expected arrivals. These three read-only functions expose
-- exactly that and nothing more. Existing tables, policies and triggers are not changed.
--
-- Each function: SECURITY DEFINER, empty search_path, explicit role check inside, execute granted to
-- authenticated only (not anon, not public).

-- 1) Gym capacity: max_capacity only. Returns NULL if gym_settings has no row yet.
create or replace function public.gym_capacity()
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select s.max_capacity
  from public.gym_settings s
  where s.id = 1
    and private.has_any_role(array['OWNER','RECEPTIONIST','TRAINER','MEMBER']::public.app_role[]);
$$;

-- 2) The caller's current trainer: public-facing fields only (no email, phone or user id).
create or replace function public.my_trainer()
returns table (
  display_name text,
  public_avatar_path text,
  bio text,
  experience_years integer,
  specializations text[]
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    coalesce(tp.display_name, p.full_name) as display_name,
    tp.public_avatar_path,
    tp.bio,
    tp.experience_years,
    coalesce(tp.specializations, '{}')
  from public.trainer_clients tc
  join public.profiles p on p.id = tc.trainer_user_id
  left join public.trainer_profiles tp on tp.user_id = tc.trainer_user_id
  where tc.member_user_id = (select auth.uid())
    and tc.status = 'ACTIVE'
    and private.has_any_role(array['MEMBER']::public.app_role[])
  order by tc.started_on desc
  limit 1;
$$;

-- 3) Expected arrivals today (Asia/Kolkata), as hourly counts. Aggregate only: no identities.
create or replace function public.expected_arrivals()
returns table (hour_start timestamptz, planned_count integer)
language sql
stable
security definer
set search_path = ''
as $$
  select date_trunc('hour', v.expected_at) as hour_start, count(*)::integer as planned_count
  from public.arrival_votes v
  where v.arrival_date = (now() at time zone 'Asia/Kolkata')::date
    and v.status = 'PLANNED'
    and private.has_any_role(array['OWNER','RECEPTIONIST','TRAINER','MEMBER']::public.app_role[])
  group by 1
  order by 1;
$$;

revoke all on function public.gym_capacity() from public, anon;
revoke all on function public.my_trainer() from public, anon;
revoke all on function public.expected_arrivals() from public, anon;
grant execute on function public.gym_capacity() to authenticated;
grant execute on function public.my_trainer() to authenticated;
grant execute on function public.expected_arrivals() to authenticated;

-- Rollback (if ever needed):
--   drop function public.gym_capacity();
--   drop function public.my_trainer();
--   drop function public.expected_arrivals();
