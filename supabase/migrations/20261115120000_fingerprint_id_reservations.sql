-- Fingerprint ID reservations for new registrations.
--
-- Flow: a new member opens the registration form (from an invitation). The form gets a fingerprint ID from
-- the server. The fingerprint reader enrolls the finger as that ID and reports it back. When staff approve the
-- registration and the account is created, the ID is linked to the new member automatically.
--
-- Safety: IDs come from a database SEQUENCE. nextval() is atomic, so two people registering at the same moment
-- can never get the same number, and it is never rolled back, so a number is never reused even if the
-- registration is abandoned, rejected or the request fails. Gaps are possible and harmless.
--
-- One ID per invitation (a refresh of the form returns the same ID). No existing table, policy or function is
-- changed. One trigger is added on registration_requests, and it can never block account creation.

create sequence if not exists public.fingerprint_id_seq as bigint minvalue 1 start 1 no cycle;

-- Start after the highest numeric fingerprint ID already linked, so a new ID never collides with an existing one.
do $$
declare
  m bigint;
begin
  select coalesce(max(device_member_identifier::bigint), 0) into m
    from public.member_device_mappings
   where device_member_identifier ~ '^[0-9]{1,15}$';
  perform setval('public.fingerprint_id_seq', greatest(m, 1), m > 0);
end $$;

create table if not exists public.fingerprint_reservations (
  fingerprint_id bigint primary key,
  invitation_id uuid not null unique references public.registration_invitations(id),
  status text not null default 'RESERVED' check (status in ('RESERVED', 'ENROLLED', 'LINKED')),
  device_id uuid references public.devices(id),
  enrolled_at timestamptz,
  linked_user_id uuid references auth.users(id),
  linked_at timestamptz,
  created_at timestamptz not null default now(),
  constraint enrolled_needs_device check (status = 'RESERVED' or device_id is not null),
  constraint linked_needs_user check (status <> 'LINKED' or linked_user_id is not null)
);
-- Row level security is on (every public table); with no policies nobody reads it directly. Staff use the functions below.
alter table public.fingerprint_reservations enable row level security;

-- Link an enrolled reservation to the account created for its invitation. Safe to call any number of times.
create or replace function private.link_fingerprint_for_invitation(p_invitation_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.fingerprint_reservations%rowtype;
  v_user uuid;
begin
  select * into r from public.fingerprint_reservations where invitation_id = p_invitation_id for update;
  if not found then
    return false;
  end if;
  if r.status = 'LINKED' then
    return true;
  end if;
  if r.status <> 'ENROLLED' then
    return false; -- finger not enrolled yet; linking happens when the reader reports it
  end if;

  select rr.auth_user_id into v_user
    from public.registration_requests rr
   where rr.invitation_id = p_invitation_id and rr.provisioning_status = 'COMPLETED' and rr.auth_user_id is not null
   order by rr.submitted_at desc
   limit 1;
  if v_user is null or private.person_kind(v_user) is null then
    return false; -- account not created yet
  end if;

  insert into public.member_device_mappings (device_id, device_member_identifier, member_user_id, is_active)
  values (r.device_id, r.fingerprint_id::text, v_user, true)
  on conflict (device_id, device_member_identifier) do update
    set member_user_id = excluded.member_user_id, is_active = true, revoked_at = null;

  update public.fingerprint_reservations
     set status = 'LINKED', linked_user_id = v_user, linked_at = now()
   where fingerprint_id = r.fingerprint_id;

  insert into public.audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
  values (null, 'fingerprint_linked', 'member_device_mappings', v_user,
          jsonb_build_object('fingerprint_id', r.fingerprint_id, 'device_id', r.device_id, 'invitation_id', p_invitation_id));
  return true;
end;
$$;

-- When an account is created for an approved registration, link its fingerprint. Never blocks provisioning.
create or replace function private.on_registration_provisioned()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  begin
    perform private.link_fingerprint_for_invitation(new.invitation_id);
  exception when others then
    raise warning 'fingerprint link failed for invitation %: %', new.invitation_id, sqlerrm;
  end;
  return new;
end;
$$;

drop trigger if exists link_fingerprint_after_provision on public.registration_requests;
create trigger link_fingerprint_after_provision
  after update of provisioning_status on public.registration_requests
  for each row
  when (new.provisioning_status = 'COMPLETED' and old.provisioning_status is distinct from 'COMPLETED')
  execute function private.on_registration_provisioned();

-- 1) Reserve (or return) the fingerprint ID for an invitation. Called by the Edge Function with the SHA-256 of the token.
create or replace function public.reserve_fingerprint_id(p_token_hash text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  inv public.registration_invitations%rowtype;
  r public.fingerprint_reservations%rowtype;
  v_id bigint;
begin
  if p_token_hash is null or p_token_hash !~ '^[a-f0-9]{64}$' then
    return jsonb_build_object('ok', false, 'code', 'invalid_invitation');
  end if;
  select * into inv from public.registration_invitations where token_hash = p_token_hash;
  if not found or inv.status = 'REVOKED' then
    return jsonb_build_object('ok', false, 'code', 'invalid_invitation');
  end if;

  -- Serialise per invitation so a double-click or refresh cannot reserve two numbers.
  perform pg_advisory_xact_lock(hashtext(inv.id::text));

  select * into r from public.fingerprint_reservations where invitation_id = inv.id;
  if found then
    return jsonb_build_object('ok', true, 'fingerprint_id', r.fingerprint_id, 'status', r.status);
  end if;
  if inv.status <> 'ACTIVE' or inv.expires_at <= now() then
    return jsonb_build_object('ok', false, 'code', 'invalid_invitation');
  end if;

  v_id := nextval('public.fingerprint_id_seq');
  insert into public.fingerprint_reservations (fingerprint_id, invitation_id) values (v_id, inv.id);
  return jsonb_build_object('ok', true, 'fingerprint_id', v_id, 'status', 'RESERVED');
end;
$$;

-- 2) The reader reports "I enrolled a finger as ID N". Authenticated by the device secret (hashed by the Edge Function).
create or replace function public.confirm_fingerprint_enrollment(p_device_identifier text, p_credential_hash text, p_fingerprint_id bigint)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_dev public.devices%rowtype;
  r public.fingerprint_reservations%rowtype;
  v_linked boolean := false;
begin
  select * into v_dev from public.devices where device_identifier = p_device_identifier;
  if not found or v_dev.credential_hash <> p_credential_hash then
    return jsonb_build_object('ok', false, 'code', 'unauthorized');
  end if;
  if v_dev.status <> 'ACTIVE' then
    return jsonb_build_object('ok', false, 'code', 'device_inactive');
  end if;

  select * into r from public.fingerprint_reservations where fingerprint_id = p_fingerprint_id for update;
  if not found then
    return jsonb_build_object('ok', false, 'code', 'not_reserved');
  end if;

  if r.status = 'RESERVED' then
    update public.fingerprint_reservations
       set status = 'ENROLLED', device_id = v_dev.id, enrolled_at = now()
     where fingerprint_id = r.fingerprint_id;
  elsif r.device_id is distinct from v_dev.id then
    return jsonb_build_object('ok', false, 'code', 'enrolled_on_other_device');
  end if;

  v_linked := private.link_fingerprint_for_invitation(r.invitation_id);
  update public.devices set last_heartbeat_at = now() where id = v_dev.id;
  return jsonb_build_object('ok', true, 'status', (select status from public.fingerprint_reservations where fingerprint_id = r.fingerprint_id), 'linked', v_linked);
end;
$$;

-- 3) Which ID should the reader enroll next? The lowest reserved ID whose finger has not been enrolled yet.
create or replace function public.next_fingerprint_enrollment(p_device_identifier text, p_credential_hash text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_dev public.devices%rowtype;
  v_next bigint;
  v_waiting integer;
begin
  select * into v_dev from public.devices where device_identifier = p_device_identifier;
  if not found or v_dev.credential_hash <> p_credential_hash then
    return jsonb_build_object('ok', false, 'code', 'unauthorized');
  end if;
  if v_dev.status <> 'ACTIVE' then
    return jsonb_build_object('ok', false, 'code', 'device_inactive');
  end if;
  select min(fingerprint_id), count(*) into v_next, v_waiting from public.fingerprint_reservations where status = 'RESERVED';
  return jsonb_build_object('ok', true, 'next_id', v_next, 'waiting', v_waiting);
end;
$$;

-- 4) Staff: reservations with the person's name, and a manual "link now" if the automatic link did not run.
create or replace function public.list_fingerprint_reservations()
returns table (fingerprint_id bigint, status text, invitation_id uuid, intended_name text, created_at timestamptz, enrolled_at timestamptz, linked_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select r.fingerprint_id, r.status, r.invitation_id, i.intended_name, r.created_at, r.enrolled_at, r.linked_at
    from public.fingerprint_reservations r
    join public.registration_invitations i on i.id = r.invitation_id
   where private.has_any_role(array['OWNER','RECEPTIONIST']::public.app_role[])
   order by r.fingerprint_id desc
   limit 200;
$$;

create or replace function public.link_fingerprint_now(p_invitation_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.has_any_role(array['OWNER','RECEPTIONIST']::public.app_role[]) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  return private.link_fingerprint_for_invitation(p_invitation_id);
end;
$$;

revoke all on function public.reserve_fingerprint_id(text) from public, anon, authenticated;
revoke all on function public.confirm_fingerprint_enrollment(text, text, bigint) from public, anon, authenticated;
revoke all on function public.next_fingerprint_enrollment(text, text) from public, anon, authenticated;
grant execute on function public.reserve_fingerprint_id(text) to service_role;
grant execute on function public.confirm_fingerprint_enrollment(text, text, bigint) to service_role;
grant execute on function public.next_fingerprint_enrollment(text, text) to service_role;

revoke all on function public.list_fingerprint_reservations() from public, anon;
revoke all on function public.link_fingerprint_now(uuid) from public, anon;
grant execute on function public.list_fingerprint_reservations() to authenticated;
grant execute on function public.link_fingerprint_now(uuid) to authenticated;
