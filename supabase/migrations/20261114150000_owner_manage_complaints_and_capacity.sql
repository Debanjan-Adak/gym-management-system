-- Owner management functions: complaint status, community-sharing review, gym capacity.
--
-- Why: policies give owners no UPDATE on complaints and no INSERT on gym_settings, so the app cannot
-- change a complaint's status, approve "share with members", or create the settings row. Rather than
-- loosen table policies, these functions do exactly those actions, check the caller's role inside,
-- write an audit_logs row, and (for complaints) notify the member.
--
-- Additive only: no existing table, policy or trigger is changed.
-- Each function: SECURITY DEFINER, empty search_path, OWNER-only, execute for authenticated only.

-- 1) Change a complaint's status. Sets resolved_at when resolving, clears it when reopening.
create or replace function public.set_complaint_status(p_complaint_id uuid, p_status public.complaint_status)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_owner uuid;
  v_old public.complaint_status;
begin
  if not private.has_any_role(array['OWNER']::public.app_role[]) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;

  select created_by, status into v_owner, v_old from public.complaints where id = p_complaint_id for update;
  if not found then
    raise exception 'Complaint not found' using errcode = 'P0002';
  end if;
  if v_old = p_status then
    return;
  end if;

  update public.complaints
     set status = p_status,
         resolved_at = case when p_status = 'RESOLVED' then now() else null end
   where id = p_complaint_id;

  insert into public.audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
  values (v_actor, 'complaint_status_changed', 'complaints', p_complaint_id,
          jsonb_build_object('from', v_old, 'to', p_status));

  insert into public.notifications (user_id, notification_type, title, body, data)
  values (v_owner, 'complaint_status', 'Your complaint was updated',
          'Status: ' || initcap(replace(lower(p_status::text), '_', ' ')),
          jsonb_build_object('complaint_id', p_complaint_id));
end;
$$;

-- 2) Review a member's request to share a complaint with the community.
--    Approve -> COMMUNITY. Decline -> PRIVATE. Only valid while COMMUNITY_PENDING.
create or replace function public.review_community_request(p_complaint_id uuid, p_approve boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_owner uuid;
  v_vis public.complaint_visibility;
begin
  if not private.has_any_role(array['OWNER']::public.app_role[]) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;

  select created_by, visibility into v_owner, v_vis from public.complaints where id = p_complaint_id for update;
  if not found then
    raise exception 'Complaint not found' using errcode = 'P0002';
  end if;
  if v_vis <> 'COMMUNITY_PENDING' then
    raise exception 'Complaint is not waiting for a sharing review' using errcode = '22023';
  end if;

  update public.complaints
     set visibility = case when p_approve then 'COMMUNITY'::public.complaint_visibility else 'PRIVATE'::public.complaint_visibility end
   where id = p_complaint_id;

  insert into public.audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
  values (v_actor, case when p_approve then 'complaint_shared' else 'complaint_share_declined' end,
          'complaints', p_complaint_id, '{}'::jsonb);

  insert into public.notifications (user_id, notification_type, title, body, data)
  values (v_owner, 'complaint_share',
          case when p_approve then 'Your complaint is now shared with members' else 'Your complaint stays private' end,
          null, jsonb_build_object('complaint_id', p_complaint_id));
end;
$$;

-- 3) Set the gym's maximum capacity. Creates the single settings row (id = 1) if it does not exist yet.
create or replace function public.set_gym_capacity(p_max_capacity integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_old integer;
begin
  if not private.has_any_role(array['OWNER']::public.app_role[]) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  if p_max_capacity is null or p_max_capacity < 1 or p_max_capacity > 10000 then
    raise exception 'Capacity must be between 1 and 10000' using errcode = '22023';
  end if;

  select max_capacity into v_old from public.gym_settings where id = 1;

  insert into public.gym_settings (id, max_capacity) values (1, p_max_capacity)
  on conflict (id) do update set max_capacity = excluded.max_capacity;

  insert into public.audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
  values (v_actor, 'gym_capacity_set', 'gym_settings', null,
          jsonb_build_object('from', v_old, 'to', p_max_capacity));
end;
$$;

revoke all on function public.set_complaint_status(uuid, public.complaint_status) from public, anon;
revoke all on function public.review_community_request(uuid, boolean) from public, anon;
revoke all on function public.set_gym_capacity(integer) from public, anon;
grant execute on function public.set_complaint_status(uuid, public.complaint_status) to authenticated;
grant execute on function public.review_community_request(uuid, boolean) to authenticated;
grant execute on function public.set_gym_capacity(integer) to authenticated;

-- Rollback (if ever needed):
--   drop function public.set_complaint_status(uuid, public.complaint_status);
--   drop function public.review_community_request(uuid, boolean);
--   drop function public.set_gym_capacity(integer);
