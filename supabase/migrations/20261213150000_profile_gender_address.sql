-- Gender and address on the profile, for the member ID card (client request, 13 Dec 2026).
-- Additive only: two nullable columns, read grants, a copy trigger at provisioning and two setter functions.
-- Existing functions and triggers are not changed.

-- 1. Columns ------------------------------------------------------------------------------------------------------
alter table public.profiles
  add column gender text check (gender in ('MALE', 'FEMALE', 'OTHER')),
  add column address text check (char_length(address) between 1 and 300);

-- profiles uses column grants: reading follows the existing row policy (own row, owner, front desk).
grant select (gender, address) on public.profiles to authenticated;

-- 2. Copy from the sign-up form when the account is made (same moment as copy_registration_details).
--    Never overwrites a value already there; a failure is only a warning so provisioning cannot break.
create function private.copy_registration_gender_address()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_gender text := upper(btrim(coalesce(new.form_data ->> 'gender', '')));
  v_address text := nullif(btrim(coalesce(new.form_data ->> 'address', '')), '');
begin
  begin
    if v_gender not in ('MALE', 'FEMALE', 'OTHER') then v_gender := null; end if;
    if char_length(v_address) > 300 then v_address := null; end if;
    update public.profiles
    set gender = coalesce(gender, v_gender),
        address = coalesce(address, v_address)
    where id = new.auth_user_id;
  exception when others then
    raise warning 'copy gender/address failed for request %: %', new.id, sqlerrm;
  end;
  return new;
end;
$$;
revoke all on function private.copy_registration_gender_address() from public, anon, authenticated;
create trigger copy_registration_gender_address_after_link
  after update of auth_user_id on public.registration_requests
  for each row when (new.auth_user_id is not null and old.auth_user_id is distinct from new.auth_user_id)
  execute function private.copy_registration_gender_address();

-- 3. Setters. Empty text clears the value.
create function private.clean_gender(p text) returns text language sql immutable set search_path = '' as $$
  select nullif(upper(btrim(coalesce(p, ''))), '')
$$;

-- Anyone signed in, for their own profile.
create function public.set_my_gender_address(p_gender text, p_address text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := (select auth.uid());
  v_gender text := private.clean_gender(p_gender);
  v_address text := nullif(btrim(coalesce(p_address, '')), '');
begin
  if v_actor is null or not private.has_any_role(array['OWNER','RECEPTIONIST','TRAINER','MEMBER']::public.app_role[]) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  if v_gender is not null and v_gender not in ('MALE', 'FEMALE', 'OTHER') then
    raise exception 'Pick a gender' using errcode = '22023';
  end if;
  if char_length(v_address) > 300 then
    raise exception 'Address is too long' using errcode = '22023';
  end if;
  update public.profiles set gender = v_gender, address = v_address where id = v_actor;
  insert into public.audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
  values (v_actor, 'own_gender_address_updated', 'profiles', v_actor, '{}'::jsonb);
end;
$$;

-- Owner and front desk, for a member.
create function public.staff_set_member_gender_address(p_member uuid, p_gender text, p_address text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := (select auth.uid());
  v_gender text := private.clean_gender(p_gender);
  v_address text := nullif(btrim(coalesce(p_address, '')), '');
begin
  if not private.has_any_role(array['OWNER','RECEPTIONIST']::public.app_role[]) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  if not exists (select 1 from public.user_roles ur where ur.user_id = p_member and ur.role = 'MEMBER') then
    raise exception 'Member not found' using errcode = '22023';
  end if;
  if v_gender is not null and v_gender not in ('MALE', 'FEMALE', 'OTHER') then
    raise exception 'Pick a gender' using errcode = '22023';
  end if;
  if char_length(v_address) > 300 then
    raise exception 'Address is too long' using errcode = '22023';
  end if;
  update public.profiles set gender = v_gender, address = v_address where id = p_member;
  insert into public.audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
  values (v_actor, 'member_gender_address_updated', 'profiles', p_member, '{}'::jsonb);
end;
$$;

revoke all on function private.clean_gender(text) from public, anon, authenticated;
revoke all on function public.set_my_gender_address(text, text) from public, anon;
revoke all on function public.staff_set_member_gender_address(uuid, text, text) from public, anon;
grant execute on function public.set_my_gender_address(text, text) to authenticated;
grant execute on function public.staff_set_member_gender_address(uuid, text, text) to authenticated;
