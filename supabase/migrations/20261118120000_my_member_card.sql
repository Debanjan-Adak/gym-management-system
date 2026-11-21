-- The member's own digital card: name, device member number, gym name, current plan and end date.
-- Read-only, own row only (actor from the JWT). Returns no row for anyone who is not an active MEMBER.
create or replace function public.my_member_card()
returns table(full_name text, member_no text, gym_name text, plan_name text, end_date date, subscription_status public.subscription_status)
language sql
stable
security definer
set search_path = ''
as $$
  select
    p.full_name,
    (select m.device_member_identifier
       from public.member_device_mappings m
      where m.member_user_id = p.id and m.is_active
      order by m.created_at desc
      limit 1) as member_no,
    (select g.gym_name from public.gym_public_profile g order by g.id limit 1) as gym_name,
    s.plan_name_snapshot as plan_name,
    s.end_date,
    s.status as subscription_status
  from public.profiles p
  left join lateral (
    select sub.plan_name_snapshot, sub.end_date, sub.status
      from public.subscriptions sub
     where sub.member_user_id = p.id
     order by case sub.status
                when 'ACTIVE' then 0 when 'FROZEN' then 1 when 'SCHEDULED' then 2 when 'PENDING_PAYMENT' then 3 else 4 end,
              sub.created_at desc
     limit 1
  ) s on true
  where p.id = (select auth.uid())
    and private.has_any_role(array['MEMBER']::public.app_role[]);
$$;

revoke all on function public.my_member_card() from public, anon;
grant execute on function public.my_member_card() to authenticated;
