-- Front desk member lookup. Reception cannot read user_roles (owner-only), so it cannot tell members from staff or trainers.
-- This staff-only function returns active MEMBERS matching a search, with their current membership and whether they are inside.
-- Additive: one new function, SECURITY DEFINER, empty search_path, OWNER or RECEPTIONIST only, execute for authenticated only.
-- It returns at most 50 rows and never exposes anything an owner or receptionist cannot already read (name, contact, membership).

create or replace function public.staff_member_search(p_query text default '')
returns table (
  user_id uuid, full_name text, email text, phone text,
  sub_status public.subscription_status, sub_plan text, sub_end date, inside boolean
)
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_q text := '%' || replace(replace(replace(btrim(coalesce(p_query, '')), '\', '\\'), '%', '\%'), '_', '\_') || '%';
begin
  if not private.has_any_role(array['OWNER', 'RECEPTIONIST']::public.app_role[]) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  return query
  select ur.user_id, p.full_name, p.email, p.phone, cur.status, cur.plan_name_snapshot, cur.end_date,
         exists (select 1 from public.attendance_sessions a where a.member_user_id = ur.user_id and a.status = 'ACTIVE')
  from public.user_roles ur
  join public.profiles p on p.id = ur.user_id
  left join lateral (
    select s.status, s.plan_name_snapshot, s.end_date
    from public.subscriptions s
    where s.member_user_id = ur.user_id and s.status in ('ACTIVE', 'FROZEN', 'SCHEDULED', 'EXPIRED')
    order by (s.status in ('ACTIVE', 'FROZEN')) desc, s.end_date desc
    limit 1
  ) cur on true
  where ur.role = 'MEMBER' and ur.status = 'ACTIVE'
    and (btrim(coalesce(p_query, '')) = '' or p.full_name ilike v_q or p.email ilike v_q or p.phone ilike v_q)
  order by p.full_name nulls last, p.email
  limit 50;
end;
$$;

revoke all on function public.staff_member_search(text) from public, anon;
grant execute on function public.staff_member_search(text) to authenticated, service_role;
