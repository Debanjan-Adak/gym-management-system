-- Front desk and owner assign a trainer to a member.
-- Staff (OWNER or RECEPTIONIST) cannot read user_roles, so they cannot list trainers; staff_trainers() gives the list.
-- staff_assign_trainer / staff_end_trainer is the audited way to link or unlink (the table's own policies would also allow a bare insert).
-- Additive. Each function: SECURITY DEFINER, empty search_path, role checked inside, authenticated only.

create or replace function public.staff_trainers()
returns table (user_id uuid, display_name text, active_clients integer)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not private.has_any_role(array['OWNER', 'RECEPTIONIST']::public.app_role[]) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  return query
  select ur.user_id, coalesce(tp.display_name, p.full_name, p.email, 'Trainer'),
         (select count(*) from public.trainer_clients tc where tc.trainer_user_id = ur.user_id and tc.status = 'ACTIVE')::integer
  from public.user_roles ur
  left join public.trainer_profiles tp on tp.user_id = ur.user_id
  left join public.profiles p on p.id = ur.user_id
  where ur.role = 'TRAINER' and ur.status = 'ACTIVE'
  order by 2;
end;
$$;

create or replace function public.staff_assign_trainer(p_member_id uuid, p_trainer_id uuid, p_monthly_fee numeric default 0)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_id uuid;
begin
  if not private.has_any_role(array['OWNER', 'RECEPTIONIST']::public.app_role[]) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  if coalesce(p_monthly_fee, 0) < 0 then
    raise exception 'The fee cannot be negative' using errcode = '22023';
  end if;
  if p_member_id = p_trainer_id then
    raise exception 'A trainer cannot be their own client' using errcode = '22023';
  end if;
  if private.person_kind(p_member_id) is distinct from 'MEMBER' then
    raise exception 'That person is not an active member' using errcode = '22023';
  end if;
  if private.person_kind(p_trainer_id) is distinct from 'TRAINER' then
    raise exception 'That person is not an active trainer' using errcode = '22023';
  end if;
  if exists (select 1 from public.trainer_clients where trainer_user_id = p_trainer_id and member_user_id = p_member_id and status = 'ACTIVE') then
    raise exception 'This member already has that trainer' using errcode = '22023';
  end if;
  insert into public.trainer_clients (trainer_user_id, member_user_id, assigned_by, monthly_fee)
  values (p_trainer_id, p_member_id, v_actor, coalesce(p_monthly_fee, 0))
  returning id into v_id;
  insert into public.audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
  values (v_actor, 'trainer_assigned', 'trainer_clients', v_id, jsonb_build_object('member', p_member_id, 'trainer', p_trainer_id, 'fee', p_monthly_fee));
  insert into public.notifications (user_id, notification_type, title, body, data)
  values (p_member_id, 'trainer', 'You have a trainer', 'A trainer has been assigned to you. You can see them under My trainer.', jsonb_build_object('trainer_client_id', v_id));
  return v_id;
end;
$$;

create or replace function public.staff_end_trainer(p_link_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_link public.trainer_clients;
begin
  if not private.has_any_role(array['OWNER', 'RECEPTIONIST']::public.app_role[]) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  update public.trainer_clients set status = 'COMPLETED', ended_on = (now() at time zone 'Asia/Kolkata')::date
   where id = p_link_id and status = 'ACTIVE' returning * into v_link;
  if not found then
    raise exception 'That assignment is not active' using errcode = '22023';
  end if;
  insert into public.audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
  values (v_actor, 'trainer_unassigned', 'trainer_clients', p_link_id, jsonb_build_object('member', v_link.member_user_id, 'trainer', v_link.trainer_user_id));
end;
$$;

do $$
declare f text;
begin
  foreach f in array array['staff_trainers()', 'staff_assign_trainer(uuid, uuid, numeric)', 'staff_end_trainer(uuid)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated, service_role', f);
  end loop;
end $$;
