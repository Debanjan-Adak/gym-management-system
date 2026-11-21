-- Owner and front-desk member admin: block/unblock, soft delete (archive) and restore, member details (name,
-- date of birth, phone, photo), a member directory with a status class, member groups and message templates.
-- Additive only. Soft delete never touches auth.users: it records an archive row and suspends the MEMBER role,
-- which locks the account out because private.has_any_role requires ACTIVE.

-- 1. Archive of soft-deleted members (one row per deleted member; restore removes it).
create table public.member_archive (
  member_user_id uuid primary key references public.profiles (id) on delete cascade,
  deleted_at timestamptz not null default now(),
  deleted_by uuid references auth.users (id),
  reason text check (reason is null or char_length(reason) <= 300),
  prior_role_status public.user_role_status not null
);
alter table public.member_archive enable row level security;
create policy member_archive_owner_read on public.member_archive for select to authenticated
  using (private.has_any_role(array['OWNER']::public.app_role[]));
grant select on public.member_archive to authenticated;

-- 2. Member groups (for example "Morning batch") and their members. Owner and front desk manage them.
create table public.member_groups (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (char_length(btrim(name)) between 1 and 60),
  created_by uuid default auth.uid() references auth.users (id),
  created_at timestamptz not null default now()
);
create table public.member_group_members (
  group_id uuid not null references public.member_groups (id) on delete cascade,
  member_user_id uuid not null references public.profiles (id) on delete cascade,
  added_by uuid default auth.uid() references auth.users (id),
  added_at timestamptz not null default now(),
  primary key (group_id, member_user_id)
);
create index member_group_members_member_idx on public.member_group_members (member_user_id);
alter table public.member_groups enable row level security;
alter table public.member_group_members enable row level security;
create policy member_groups_staff_all on public.member_groups for all to authenticated
  using (private.has_any_role(array['OWNER','RECEPTIONIST']::public.app_role[]))
  with check (private.has_any_role(array['OWNER','RECEPTIONIST']::public.app_role[]));
create policy member_group_members_staff_all on public.member_group_members for all to authenticated
  using (private.has_any_role(array['OWNER','RECEPTIONIST']::public.app_role[]))
  with check (private.has_any_role(array['OWNER','RECEPTIONIST']::public.app_role[]));
grant select, insert, update, delete on public.member_groups to authenticated;
grant select, insert, delete on public.member_group_members to authenticated;

-- 3. Message templates for manual WhatsApp / SMS. Placeholders: {name} {plan} {end_date} {days_left} {gym}.
create table public.message_templates (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (char_length(btrim(name)) between 1 and 60),
  kind text not null default 'GENERAL' check (kind in ('GENERAL', 'EXPIRY_REMINDER')),
  body text not null check (char_length(btrim(body)) between 1 and 1000),
  created_by uuid default auth.uid() references auth.users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger message_templates_set_updated_at before update on public.message_templates
  for each row execute function private.set_updated_at();
alter table public.message_templates enable row level security;
create policy message_templates_read on public.message_templates for select to authenticated
  using (private.has_any_role(array['OWNER','RECEPTIONIST','TRAINER']::public.app_role[]));
create policy message_templates_insert on public.message_templates for insert to authenticated
  with check (private.has_any_role(array['OWNER','RECEPTIONIST']::public.app_role[]));
create policy message_templates_update on public.message_templates for update to authenticated
  using (private.has_any_role(array['OWNER','RECEPTIONIST']::public.app_role[]))
  with check (private.has_any_role(array['OWNER','RECEPTIONIST']::public.app_role[]));
create policy message_templates_delete on public.message_templates for delete to authenticated
  using (private.has_any_role(array['OWNER','RECEPTIONIST']::public.app_role[]));
grant select, insert, update, delete on public.message_templates to authenticated;

-- 4. Block / unblock a member (OWNER). Works on the MEMBER role row only.
create function public.set_member_blocked(p_member uuid, p_blocked boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := (select auth.uid());
  v_new public.user_role_status := case when p_blocked then 'SUSPENDED' else 'ACTIVE' end;
begin
  if not private.has_any_role(array['OWNER']::public.app_role[]) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  if p_member is null or p_blocked is null then
    raise exception 'Member and state are required' using errcode = '22023';
  end if;
  if exists (select 1 from public.member_archive a where a.member_user_id = p_member) then
    raise exception 'This member is deleted. Restore them first.' using errcode = '22023';
  end if;
  update public.user_roles set status = v_new where user_id = p_member and role = 'MEMBER';
  if not found then
    raise exception 'Member not found' using errcode = '22023';
  end if;
  insert into public.audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
  values (v_actor, case when p_blocked then 'member_blocked' else 'member_unblocked' end, 'user_roles', p_member, '{}'::jsonb);
end;
$$;

-- 5. Soft delete (OWNER): archive row + suspend. Never touches auth.users or member data.
create function public.archive_member(p_member uuid, p_reason text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := (select auth.uid());
  v_status public.user_role_status;
begin
  if not private.has_any_role(array['OWNER']::public.app_role[]) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  select ur.status into v_status from public.user_roles ur
  where ur.user_id = p_member and ur.role = 'MEMBER' for update;
  if not found then
    raise exception 'Member not found' using errcode = '22023';
  end if;
  if exists (select 1 from public.member_archive a where a.member_user_id = p_member) then
    raise exception 'This member is already deleted' using errcode = '22023';
  end if;
  insert into public.member_archive (member_user_id, deleted_by, reason, prior_role_status)
  values (p_member, v_actor, nullif(btrim(coalesce(p_reason, '')), ''), v_status);
  update public.user_roles set status = 'SUSPENDED' where user_id = p_member and role = 'MEMBER';
  insert into public.audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
  values (v_actor, 'member_archived', 'member_archive', p_member,
          jsonb_build_object('prior_status', v_status, 'reason', nullif(btrim(coalesce(p_reason, '')), '')));
end;
$$;

-- 6. Restore (OWNER): put back the role status the member had before the delete.
create function public.restore_member(p_member uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := (select auth.uid());
  v_prior public.user_role_status;
begin
  if not private.has_any_role(array['OWNER']::public.app_role[]) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  delete from public.member_archive where member_user_id = p_member returning prior_role_status into v_prior;
  if not found then
    raise exception 'This member is not deleted' using errcode = '22023';
  end if;
  update public.user_roles set status = v_prior where user_id = p_member and role = 'MEMBER';
  insert into public.audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
  values (v_actor, 'member_restored', 'member_archive', p_member, jsonb_build_object('status', v_prior));
end;
$$;

-- 7. Staff edit a member's details (OWNER/RECEPTIONIST). Name, date of birth and photo are set as given
--    (null clears date of birth or photo). Phone: null leaves it unchanged, otherwise it must be +91 and 10 digits.
create function public.staff_set_member_details(
  p_member uuid, p_full_name text, p_date_of_birth date, p_avatar_path text, p_phone text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := (select auth.uid());
  v_path text := nullif(btrim(coalesce(p_avatar_path, '')), '');
  v_phone text := nullif(btrim(coalesce(p_phone, '')), '');
begin
  if not private.has_any_role(array['OWNER','RECEPTIONIST']::public.app_role[]) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  if not exists (select 1 from public.user_roles ur where ur.user_id = p_member and ur.role = 'MEMBER') then
    raise exception 'Member not found' using errcode = '22023';
  end if;
  if p_full_name is null or char_length(btrim(p_full_name)) not between 1 and 100 then
    raise exception 'Enter a name' using errcode = '22023';
  end if;
  if p_date_of_birth is not null and (p_date_of_birth <= date '1900-01-01' or p_date_of_birth > current_date) then
    raise exception 'Enter a real date of birth' using errcode = '22023';
  end if;
  if v_path is not null and (left(v_path, 37) <> p_member::text || '/' or v_path like '%..%' or char_length(v_path) > 200) then
    raise exception 'Photo path is not valid' using errcode = '22023';
  end if;
  if v_phone is not null and v_phone !~ '^\+91[6-9][0-9]{9}$' then
    raise exception 'Enter a 10-digit mobile number' using errcode = '22023';
  end if;
  update public.profiles
  set full_name = btrim(p_full_name), date_of_birth = p_date_of_birth, avatar_path = v_path,
      phone = coalesce(v_phone, phone)
  where id = p_member;
  insert into public.audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
  values (v_actor, 'member_details_updated', 'profiles', p_member,
          jsonb_build_object('phone_changed', v_phone is not null, 'photo', v_path is not null));
end;
$$;

-- 8. A signed-in person sets their own date of birth and photo.
create function public.set_my_details(p_date_of_birth date, p_avatar_path text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := (select auth.uid());
  v_path text := nullif(btrim(coalesce(p_avatar_path, '')), '');
begin
  if v_actor is null or not private.has_any_role(array['OWNER','RECEPTIONIST','TRAINER','MEMBER']::public.app_role[]) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  if p_date_of_birth is not null and (p_date_of_birth <= date '1900-01-01' or p_date_of_birth > current_date) then
    raise exception 'Enter a real date of birth' using errcode = '22023';
  end if;
  if v_path is not null and (left(v_path, 37) <> v_actor::text || '/' or v_path like '%..%' or char_length(v_path) > 200) then
    raise exception 'Photo path is not valid' using errcode = '22023';
  end if;
  update public.profiles set date_of_birth = p_date_of_birth, avatar_path = v_path where id = v_actor;
  insert into public.audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
  values (v_actor, 'own_details_updated', 'profiles', v_actor, jsonb_build_object('photo', v_path is not null));
end;
$$;

-- 9. Member directory with a status class.
--    DELETED: archived. BLOCKED: MEMBER role suspended. ACTIVE: current ACTIVE or FROZEN subscription
--    (sub_status tells which). EXPIRED: latest subscription expired. INACTIVE: anything else (no plan, cancelled,
--    starts later, awaiting payment). OWNER/RECEPTIONIST see every member (only OWNER can include deleted);
--    TRAINER sees only their ACTIVE clients and no group ids.
create function public.staff_member_directory(p_include_deleted boolean default false)
returns table (
  user_id uuid, full_name text, phone text, email text, date_of_birth date, avatar_path text,
  member_class text, sub_status public.subscription_status, sub_plan text, sub_end date,
  group_ids uuid[], deleted_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_actor uuid := (select auth.uid());
  v_staff boolean := private.has_any_role(array['OWNER','RECEPTIONIST']::public.app_role[]);
  v_owner boolean := private.has_any_role(array['OWNER']::public.app_role[]);
begin
  if not v_staff and not private.has_any_role(array['TRAINER']::public.app_role[]) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  return query
  select ur.user_id, p.full_name, p.phone, p.email, p.date_of_birth, p.avatar_path,
         case
           when a.member_user_id is not null then 'DELETED'
           when ur.status = 'SUSPENDED' then 'BLOCKED'
           when cur.status in ('ACTIVE', 'FROZEN') then 'ACTIVE'
           when cur.status = 'EXPIRED' then 'EXPIRED'
           else 'INACTIVE'
         end,
         cur.status, cur.plan_name_snapshot, cur.end_date,
         case when v_staff then coalesce((select array_agg(g.group_id) from public.member_group_members g
                                          where g.member_user_id = ur.user_id), '{}'::uuid[])
              else '{}'::uuid[] end,
         a.deleted_at
  from public.user_roles ur
  join public.profiles p on p.id = ur.user_id
  left join public.member_archive a on a.member_user_id = ur.user_id
  left join lateral (
    select s.status, s.plan_name_snapshot, s.end_date
    from public.subscriptions s
    where s.member_user_id = ur.user_id and s.status in ('ACTIVE', 'FROZEN', 'SCHEDULED', 'EXPIRED', 'PENDING_PAYMENT')
    order by (s.status in ('ACTIVE', 'FROZEN')) desc, s.end_date desc
    limit 1
  ) cur on true
  where ur.role = 'MEMBER'
    and (a.member_user_id is null or (v_owner and coalesce(p_include_deleted, false)))
    and (v_staff or exists (select 1 from public.trainer_clients tc
                            where tc.trainer_user_id = v_actor and tc.member_user_id = ur.user_id and tc.status = 'ACTIVE'))
  order by p.full_name nulls last, p.email;
end;
$$;

revoke all on function public.set_member_blocked(uuid, boolean) from public, anon;
revoke all on function public.archive_member(uuid, text) from public, anon;
revoke all on function public.restore_member(uuid) from public, anon;
revoke all on function public.staff_set_member_details(uuid, text, date, text, text) from public, anon;
revoke all on function public.set_my_details(date, text) from public, anon;
revoke all on function public.staff_member_directory(boolean) from public, anon;
grant execute on function public.set_member_blocked(uuid, boolean) to authenticated;
grant execute on function public.archive_member(uuid, text) to authenticated;
grant execute on function public.restore_member(uuid) to authenticated;
grant execute on function public.staff_set_member_details(uuid, text, date, text, text) to authenticated;
grant execute on function public.set_my_details(date, text) to authenticated;
grant execute on function public.staff_member_directory(boolean) to authenticated;

-- 10. When a registration is provisioned (auth_user_id gets set), copy the date of birth from the form and the
--     phone from the request into the new profile, without overwriting values already there. Any failure is only
--     a warning, so it can never break provisioning.
create function private.copy_registration_details()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_dob_text text := new.form_data ->> 'date_of_birth';
  v_dob date;
begin
  begin
    if v_dob_text ~ '^\d{4}-\d{2}-\d{2}$' then
      v_dob := v_dob_text::date;
      if v_dob <= date '1900-01-01' or v_dob > current_date then v_dob := null; end if;
    end if;
    update public.profiles
    set date_of_birth = coalesce(date_of_birth, v_dob),
        phone = coalesce(phone, nullif(btrim(new.phone), ''))
    where id = new.auth_user_id;
  exception when others then
    raise warning 'copy registration details failed for request %: %', new.id, sqlerrm;
  end;
  return new;
end;
$$;
revoke all on function private.copy_registration_details() from public, anon, authenticated;
create trigger copy_registration_details_after_link
  after update of auth_user_id on public.registration_requests
  for each row when (new.auth_user_id is not null and old.auth_user_id is distinct from new.auth_user_id)
  execute function private.copy_registration_details();
