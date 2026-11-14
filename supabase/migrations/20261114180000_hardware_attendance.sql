-- Hardware attendance: event intake, devices, fingerprint-to-member mapping, staff event log.
--
-- The fingerprint device calls the Edge Function `hardware-attendance-events`, which hashes the device
-- secret and calls process_attendance_event() with the service role. All state changes happen inside
-- that one function, in one transaction, under a lock on the device row.
--
-- Additive only: no existing table, policy or trigger is changed. No biometric data is stored; the device
-- sends an opaque identifier that staff map to a member.

-- 1) Process one device event. service_role only (called by the Edge Function, never by browsers).
create or replace function public.process_attendance_event(
  p_device_identifier text,
  p_credential_hash text,
  p_event_id uuid,
  p_member_identifier text,
  p_event_type public.attendance_event_type,
  p_sequence bigint,
  p_device_ts timestamptz,
  p_payload_hash text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_dev public.devices%rowtype;
  v_existing public.attendance_events%rowtype;
  v_session public.attendance_sessions%rowtype;
  v_member uuid;
  v_row_id uuid;
  v_status public.attendance_processing_status := 'PROCESSED';
  v_reason text;
  v_delta integer := 0;
  v_occ integer;
  v_cap integer;
begin
  -- Serialise all events of one device.
  select * into v_dev from public.devices where device_identifier = p_device_identifier for update;
  if not found or v_dev.credential_hash <> p_credential_hash then
    return jsonb_build_object('ok', false, 'code', 'unauthorized');
  end if;
  if v_dev.status <> 'ACTIVE' then
    return jsonb_build_object('ok', false, 'code', 'device_inactive');
  end if;
  if p_device_ts > now() + interval '5 minutes' or p_device_ts < now() - interval '7 days' then
    return jsonb_build_object('ok', false, 'code', 'bad_timestamp');
  end if;

  -- Idempotent: a repeated event id returns the original outcome and changes nothing.
  select * into v_existing from public.attendance_events where device_id = v_dev.id and event_id = p_event_id;
  if found then
    return jsonb_build_object('ok', true, 'duplicate', true, 'status', v_existing.processing_status, 'reason', v_existing.rejection_reason);
  end if;
  if exists (select 1 from public.attendance_events where device_id = v_dev.id and sequence_number = p_sequence) then
    return jsonb_build_object('ok', false, 'code', 'sequence_conflict');
  end if;

  select m.member_user_id into v_member
    from public.member_device_mappings m
   where m.device_id = v_dev.id and m.device_member_identifier = p_member_identifier and m.is_active;

  -- Always log the raw event first, so nothing the device sends is lost.
  insert into public.attendance_events
    (event_id, device_id, device_member_identifier, member_user_id, event_type, sequence_number, device_timestamp, payload_hash, processing_status)
  values
    (p_event_id, v_dev.id, p_member_identifier, v_member, p_event_type, p_sequence, p_device_ts, p_payload_hash, 'RECEIVED')
  returning id into v_row_id;

  if v_member is null then
    v_status := 'REJECTED';
    v_reason := 'unknown_member_identifier';
  elsif p_event_type = 'ENTRY' then
    if exists (select 1 from public.attendance_sessions where member_user_id = v_member and status = 'ACTIVE') then
      v_status := 'REJECTED';
      v_reason := 'already_inside';
    else
      insert into public.attendance_sessions (member_user_id, entry_event_id, check_in, status)
      values (v_member, v_row_id, p_device_ts, 'ACTIVE');
      v_delta := 1;
    end if;
  else
    select * into v_session from public.attendance_sessions where member_user_id = v_member and status = 'ACTIVE' for update;
    if not found then
      v_status := 'REJECTED';
      v_reason := 'no_active_session';
    elsif p_device_ts < v_session.check_in then
      v_status := 'REJECTED';
      v_reason := 'exit_before_entry';
    else
      update public.attendance_sessions
         set exit_event_id = v_row_id, check_out = p_device_ts, status = 'COMPLETED'
       where id = v_session.id;
      v_delta := -1;
    end if;
  end if;

  update public.attendance_events set processing_status = v_status, rejection_reason = v_reason where id = v_row_id;

  if v_delta <> 0 then
    -- Occupancy is a count and can never go below zero.
    update public.occupancy_state
       set current_occupancy = greatest(current_occupancy + v_delta, 0), updated_at = now(), last_event_at = p_device_ts
     where id = 1
    returning current_occupancy into v_occ;

    -- Hourly history in Indian time (needs a capacity on record: the table requires capacity > 0).
    select max_capacity into v_cap from public.gym_settings where id = 1;
    if v_occ is not null and v_cap is not null and v_cap > 0 then
      insert into public.occupancy_history (bucket_start, bucket_minutes, average_occupancy, peak_occupancy, minimum_occupancy, sample_count, capacity_snapshot)
      values (date_trunc('hour', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata', 60, v_occ, v_occ, v_occ, 1, v_cap)
      on conflict (bucket_start, bucket_minutes) do update set
        average_occupancy = (public.occupancy_history.average_occupancy * public.occupancy_history.sample_count + excluded.average_occupancy)
                            / (public.occupancy_history.sample_count + 1),
        peak_occupancy = greatest(public.occupancy_history.peak_occupancy, excluded.peak_occupancy),
        minimum_occupancy = least(public.occupancy_history.minimum_occupancy, excluded.minimum_occupancy),
        sample_count = public.occupancy_history.sample_count + 1;
    end if;
  end if;

  update public.devices
     set last_sequence_number = greatest(last_sequence_number, p_sequence), last_heartbeat_at = now()
   where id = v_dev.id;

  return jsonb_build_object('ok', true, 'duplicate', false, 'status', v_status, 'reason', v_reason);
end;
$$;

-- 2) Heartbeat. service_role only.
create or replace function public.device_heartbeat(p_device_identifier text, p_credential_hash text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_dev public.devices%rowtype;
begin
  select * into v_dev from public.devices where device_identifier = p_device_identifier;
  if not found or v_dev.credential_hash <> p_credential_hash then
    return jsonb_build_object('ok', false, 'code', 'unauthorized');
  end if;
  if v_dev.status <> 'ACTIVE' then
    return jsonb_build_object('ok', false, 'code', 'device_inactive');
  end if;
  update public.devices set last_heartbeat_at = now() where id = v_dev.id;
  return jsonb_build_object('ok', true);
end;
$$;

-- 3) Register a device (OWNER). Returns the raw secret ONCE; only its SHA-256 hash is stored.
create or replace function public.register_device(p_identifier text, p_name text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_secret text;
  v_id uuid;
begin
  if not private.has_any_role(array['OWNER']::public.app_role[]) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  if p_identifier is null or p_identifier !~ '^[A-Za-z0-9._-]{3,64}$' then
    raise exception 'Device identifier must be 3 to 64 letters, digits, dot, dash or underscore' using errcode = '22023';
  end if;
  if p_name is null or length(btrim(p_name)) < 2 or length(p_name) > 80 then
    raise exception 'Device name must be 2 to 80 characters' using errcode = '22023';
  end if;

  v_secret := encode(extensions.gen_random_bytes(32), 'hex');
  insert into public.devices (device_identifier, device_name, credential_hash, created_by)
  values (p_identifier, btrim(p_name), encode(extensions.digest(v_secret, 'sha256'), 'hex'), (select auth.uid()))
  returning id into v_id;

  insert into public.audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
  values ((select auth.uid()), 'device_registered', 'devices', v_id, jsonb_build_object('identifier', p_identifier));

  return jsonb_build_object('id', v_id, 'device_identifier', p_identifier, 'secret', v_secret);
end;
$$;

-- 4) Staff reads. The credential hash is never returned.
create or replace function public.list_devices()
returns table (id uuid, device_identifier text, device_name text, status public.device_status, last_heartbeat_at timestamptz, last_sequence_number bigint, created_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select d.id, d.device_identifier, d.device_name, d.status, d.last_heartbeat_at, d.last_sequence_number, d.created_at
    from public.devices d
   where private.has_any_role(array['OWNER','RECEPTIONIST']::public.app_role[])
   order by d.created_at;
$$;

create or replace function public.list_device_mappings()
returns table (id uuid, device_id uuid, device_name text, device_member_identifier text, member_user_id uuid, member_name text, member_email text, is_active boolean, created_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select m.id, m.device_id, d.device_name, m.device_member_identifier, m.member_user_id,
         p.full_name, p.email, m.is_active, m.created_at
    from public.member_device_mappings m
    join public.devices d on d.id = m.device_id
    left join public.profiles p on p.id = m.member_user_id
   where private.has_any_role(array['OWNER','RECEPTIONIST']::public.app_role[])
   order by m.created_at desc;
$$;

create or replace function public.attendance_event_log(p_limit integer default 100)
returns table (
  id uuid, received_at timestamptz, device_timestamp timestamptz, device_name text, event_type public.attendance_event_type,
  device_member_identifier text, member_name text, member_email text,
  processing_status public.attendance_processing_status, rejection_reason text
)
language sql
stable
security definer
set search_path = ''
as $$
  select e.id, e.received_at, e.device_timestamp, d.device_name, e.event_type, e.device_member_identifier,
         p.full_name, p.email, e.processing_status, e.rejection_reason
    from public.attendance_events e
    join public.devices d on d.id = e.device_id
    left join public.profiles p on p.id = e.member_user_id
   where private.has_any_role(array['OWNER','RECEPTIONIST']::public.app_role[])
   order by e.received_at desc
   limit least(greatest(coalesce(p_limit, 100), 1), 500);
$$;

-- 5) Map a device's opaque fingerprint identifier to a member (OWNER or RECEPTIONIST). Re-mapping reassigns.
create or replace function public.set_device_mapping(p_device_id uuid, p_identifier text, p_member_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
begin
  if not private.has_any_role(array['OWNER','RECEPTIONIST']::public.app_role[]) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  if p_identifier is null or length(btrim(p_identifier)) < 1 or length(p_identifier) > 100 then
    raise exception 'Fingerprint ID must be 1 to 100 characters' using errcode = '22023';
  end if;
  if not exists (select 1 from public.devices where id = p_device_id) then
    raise exception 'Device not found' using errcode = 'P0002';
  end if;
  if not exists (select 1 from public.user_roles where user_id = p_member_user_id and role = 'MEMBER' and status = 'ACTIVE') then
    raise exception 'That person is not an active member' using errcode = '22023';
  end if;

  insert into public.member_device_mappings (device_id, device_member_identifier, member_user_id, is_active, created_by)
  values (p_device_id, btrim(p_identifier), p_member_user_id, true, v_actor)
  on conflict (device_id, device_member_identifier) do update
    set member_user_id = excluded.member_user_id, is_active = true, revoked_at = null, created_by = v_actor;

  insert into public.audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
  values (v_actor, 'device_mapping_set', 'member_device_mappings', p_member_user_id,
          jsonb_build_object('device_id', p_device_id, 'identifier', btrim(p_identifier)));
end;
$$;

-- 6) Remove a mapping (keeps the row, marks it revoked).
create or replace function public.revoke_device_mapping(p_mapping_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.has_any_role(array['OWNER','RECEPTIONIST']::public.app_role[]) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  update public.member_device_mappings set is_active = false, revoked_at = now() where id = p_mapping_id and is_active;
  insert into public.audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
  values ((select auth.uid()), 'device_mapping_revoked', 'member_device_mappings', p_mapping_id, '{}'::jsonb);
end;
$$;

-- Grants: device functions only for the service role; staff functions only for signed-in users.
revoke all on function public.process_attendance_event(text, text, uuid, text, public.attendance_event_type, bigint, timestamptz, text) from public, anon, authenticated;
revoke all on function public.device_heartbeat(text, text) from public, anon, authenticated;
grant execute on function public.process_attendance_event(text, text, uuid, text, public.attendance_event_type, bigint, timestamptz, text) to service_role;
grant execute on function public.device_heartbeat(text, text) to service_role;

revoke all on function public.register_device(text, text) from public, anon;
revoke all on function public.list_devices() from public, anon;
revoke all on function public.list_device_mappings() from public, anon;
revoke all on function public.attendance_event_log(integer) from public, anon;
revoke all on function public.set_device_mapping(uuid, text, uuid) from public, anon;
revoke all on function public.revoke_device_mapping(uuid) from public, anon;
grant execute on function public.register_device(text, text) to authenticated;
grant execute on function public.list_devices() to authenticated;
grant execute on function public.list_device_mappings() to authenticated;
grant execute on function public.attendance_event_log(integer) to authenticated;
grant execute on function public.set_device_mapping(uuid, text, uuid) to authenticated;
grant execute on function public.revoke_device_mapping(uuid) to authenticated;

-- Rollback (if ever needed): drop each function above with its argument list.
