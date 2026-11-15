-- A trainer's own client list. Trainers cannot read profiles or user_roles, so they cannot see their clients' names.
-- This trainer-only function returns the caller's ACTIVE clients with name, contact, current membership and last visit.
-- Additive: one function, SECURITY DEFINER, empty search_path, TRAINER role checked inside, authenticated only.
-- It only ever returns the caller's own clients (trainer_user_id = the verified caller), never anyone else's.

create or replace function public.trainer_my_clients()
returns table (
  link_id uuid, member_user_id uuid, full_name text, email text, phone text, started_on date,
  sub_status public.subscription_status, sub_end date, last_visit timestamptz
)
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
begin
  if not private.has_any_role(array['TRAINER']::public.app_role[]) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  return query
  select tc.id, tc.member_user_id, p.full_name, p.email, p.phone, tc.started_on, cur.status, cur.end_date,
         (select max(a.check_in) from public.attendance_sessions a where a.member_user_id = tc.member_user_id)
  from public.trainer_clients tc
  join public.profiles p on p.id = tc.member_user_id
  left join lateral (
    select s.status, s.end_date
    from public.subscriptions s
    where s.member_user_id = tc.member_user_id and s.status in ('ACTIVE', 'FROZEN', 'SCHEDULED', 'EXPIRED')
    order by (s.status in ('ACTIVE', 'FROZEN')) desc, s.end_date desc
    limit 1
  ) cur on true
  where tc.trainer_user_id = v_actor and tc.status = 'ACTIVE'
  order by p.full_name nulls last, p.email;
end;
$$;

revoke all on function public.trainer_my_clients() from public, anon;
grant execute on function public.trainer_my_clients() to authenticated, service_role;
