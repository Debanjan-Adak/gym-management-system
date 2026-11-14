-- Attendance v2: tap-toggle (first tap IN, next tap OUT), 12-hour auto-exit for members, trainer presence.
--
-- Device flow: fingerprint reader -> ESP32 -> HTTP request with a user id (and optionally a time).
-- The device does not need to say ENTRY or EXIT, send an event id, or keep a sequence number:
--   * event type:  omitted -> the server decides (no open visit => ENTRY, open visit => EXIT)
--   * event id:    omitted -> derived from device + user + time, so re-sending the same tap is idempotent
--   * sequence:    omitted -> the server assigns the next number
--   * time:        omitted -> the server's time is used
--
-- Rules:
--   * MEMBERS: an open visit is closed automatically 12 hours after check-in (check-out = check-in + 12h).
--   * TRAINERS: tracked as "present", never auto-closed, and not counted in gym occupancy.
--   * A second tap by the same person within 10 seconds is ignored (accidental double tap).
--
-- Schema change (one, narrow): valid_session_state used to require a person in manually_closed_by for every
-- MANUALLY_CLOSED session. A system auto-close has no person, so that requirement is dropped for
-- MANUALLY_CLOSED only. ACTIVE and COMPLETED rules are unchanged.

alter table public.attendance_sessions drop constraint valid_session_state;
alter table public.attendance_sessions add constraint valid_session_state check (
  (status = 'ACTIVE' and check_out is null and exit_event_id is null and manually_closed_by is null)
  or (status = 'COMPLETED' and check_out is not null and exit_event_id is not null and manually_closed_by is null)
  or (status = 'MANUALLY_CLOSED' and check_out is not null)
);

-- Who is this user for attendance purposes: 'MEMBER', 'TRAINER' (members win if someone is both), or null.
create or replace function private.person_kind(p_user uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when exists (select 1 from public.user_roles where user_id = p_user and role = 'MEMBER' and status = 'ACTIVE') then 'MEMBER'
    when exists (select 1 from public.user_roles where user_id = p_user and role = 'TRAINER' and status = 'ACTIVE') then 'TRAINER'
    else null
  end;
$$;

-- Close members' visits older than 12 hours and re-count the gym. Trainers are exempt.
create or replace function public.close_stale_sessions()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_closed integer;
begin
  with c as (
    update public.attendance_sessions s
       set status = 'MANUALLY_CLOSED', check_out = s.check_in + interval '12 hours'
     where s.status = 'ACTIVE'
       and s.check_in < now() - interval '12 hours'
       and private.person_kind(s.member_user_id) is distinct from 'TRAINER'
    returning 1
  )
  select count(*) into v_closed from c;

  if v_closed > 0 then
    update public.occupancy_state
       set current_occupancy = (select count(*) from public.attendance_sessions s
                                 where s.status = 'ACTIVE' and private.person_kind(s.member_user_id) is distinct from 'TRAINER'),
           updated_at = now()
     where id = 1;
    insert into public.audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
    values (null, 'sessions_auto_closed', 'attendance_sessions', null, jsonb_build_object('count', v_closed, 'after_hours', 12));
  end if;
  return v_closed;
end;
$$;

-- Replace the intake function with the tap-toggle version (new argument list).
drop function if exists public.process_attendance_event(text, text, uuid, text, public.attendance_event_type, bigint, timestamptz, text);

create or replace function public.process_attendance_event(
  p_device_identifier text,
  p_credential_hash text,
  p_member_identifier text,
  p_event_id uuid default null,
  p_event_type public.attendance_event_type default null,
  p_sequence bigint default null,
  p_device_ts timestamptz default null,
  p_payload_hash text default null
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
  v_ts timestamptz := coalesce(p_device_ts, now());
  v_event_id uuid;
  v_seq bigint;
  v_member uuid;
  v_kind text;
  v_type public.attendance_event_type;
  v_row_id uuid;
  v_status public.attendance_processing_status := 'PROCESSED';
  v_reason text;
  v_delta integer := 0;
  v_occ integer;
  v_cap integer;
begin
  select * into v_dev from public.devices where device_identifier = p_device_identifier for update;
  if not found or v_dev.credential_hash <> p_credential_hash then
    return jsonb_build_object('ok', false, 'code', 'unauthorized');
  end if;
  if v_dev.status <> 'ACTIVE' then
    return jsonb_build_object('ok', false, 'code', 'device_inactive');
  end if;
  if v_ts > now() + interval '5 minutes' or v_ts < now() - interval '7 days' then
    return jsonb_build_object('ok', false, 'code', 'bad_timestamp');
  end if;

  perform public.close_stale_sessions();

  v_event_id := coalesce(p_event_id, md5(v_dev.id::text || '|' || p_member_identifier || '|' || v_ts::text)::uuid);

  select * into v_existing from public.attendance_events where device_id = v_dev.id and event_id = v_event_id;
  if found then
    return jsonb_build_object('ok', true, 'duplicate', true, 'status', v_existing.processing_status,
                              'reason', v_existing.rejection_reason, 'event_type', v_existing.event_type);
  end if;
  if p_sequence is not null and exists (select 1 from public.attendance_events where device_id = v_dev.id and sequence_number = p_sequence) then
    return jsonb_build_object('ok', false, 'code', 'sequence_conflict');
  end if;
  v_seq := coalesce(p_sequence, (select coalesce(max(sequence_number), 0) + 1 from public.attendance_events where device_id = v_dev.id));

  select m.member_user_id into v_member
    from public.member_device_mappings m
   where m.device_id = v_dev.id and m.device_member_identifier = p_member_identifier and m.is_active;
  if v_member is not null then
    v_kind := private.person_kind(v_member);
  end if;

  v_type := coalesce(
    p_event_type,
    case when v_member is not null and exists (select 1 from public.attendance_sessions where member_user_id = v_member and status = 'ACTIVE')
         then 'EXIT'::public.attendance_event_type else 'ENTRY'::public.attendance_event_type end
  );

  insert into public.attendance_events
    (event_id, device_id, device_member_identifier, member_user_id, event_type, sequence_number, device_timestamp, payload_hash, processing_status)
  values
    (v_event_id, v_dev.id, p_member_identifier, v_member, v_type, v_seq, v_ts, p_payload_hash, 'RECEIVED')
  returning id into v_row_id;

  if v_member is null then
    v_status := 'REJECTED'; v_reason := 'unknown_member_identifier';
  elsif v_kind is null then
    v_status := 'REJECTED'; v_reason := 'not_an_active_member_or_trainer';
  elsif exists (select 1 from public.attendance_events e
                 where e.member_user_id = v_member and e.processing_status = 'PROCESSED'
                   and e.device_timestamp between v_ts - interval '10 seconds' and v_ts + interval '10 seconds') then
    v_status := 'REJECTED'; v_reason := 'too_soon';
  elsif v_type = 'ENTRY' then
    if exists (select 1 from public.attendance_sessions where member_user_id = v_member and status = 'ACTIVE') then
      v_status := 'REJECTED'; v_reason := 'already_inside';
    else
      insert into public.attendance_sessions (member_user_id, entry_event_id, check_in, status)
      values (v_member, v_row_id, v_ts, 'ACTIVE');
      v_delta := case when v_kind = 'MEMBER' then 1 else 0 end;
    end if;
  else
    select * into v_session from public.attendance_sessions where member_user_id = v_member and status = 'ACTIVE' for update;
    if not found then
      v_status := 'REJECTED'; v_reason := 'no_active_session';
    elsif v_ts < v_session.check_in then
      v_status := 'REJECTED'; v_reason := 'exit_before_entry';
    else
      update public.attendance_sessions set exit_event_id = v_row_id, check_out = v_ts, status = 'COMPLETED' where id = v_session.id;
      v_delta := case when v_kind = 'MEMBER' then -1 else 0 end;
    end if;
  end if;

  update public.attendance_events set processing_status = v_status, rejection_reason = v_reason where id = v_row_id;

  if v_delta <> 0 then
    update public.occupancy_state
       set current_occupancy = greatest(current_occupancy + v_delta, 0), updated_at = now(), last_event_at = v_ts
     where id = 1
    returning current_occupancy into v_occ;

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
     set last_sequence_number = greatest(last_sequence_number, v_seq), last_heartbeat_at = now()
   where id = v_dev.id;

  return jsonb_build_object('ok', true, 'duplicate', false, 'status', v_status, 'reason', v_reason,
                            'event_type', v_type, 'person', v_kind);
end;
$$;

-- Heartbeat also sweeps stale visits, so the count stays right even when nobody taps.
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
  perform public.close_stale_sessions();
  return jsonb_build_object('ok', true);
end;
$$;

-- Trainers may now be linked to a fingerprint too (members still count toward occupancy; trainers do not).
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
  if private.person_kind(p_member_user_id) is null then
    raise exception 'That person is not an active member or trainer' using errcode = '22023';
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

-- How many trainers are in the gym right now (a count, never names). Any gym role may read it.
create or replace function public.trainers_present()
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::integer
    from public.attendance_sessions s
   where s.status = 'ACTIVE'
     and private.person_kind(s.member_user_id) = 'TRAINER'
     and private.has_any_role(array['OWNER','RECEPTIONIST','TRAINER','MEMBER']::public.app_role[]);
$$;

revoke all on function public.process_attendance_event(text, text, text, uuid, public.attendance_event_type, bigint, timestamptz, text) from public, anon, authenticated;
revoke all on function public.close_stale_sessions() from public, anon, authenticated;
revoke all on function public.trainers_present() from public, anon;
revoke all on function public.set_device_mapping(uuid, text, uuid) from public, anon;
grant execute on function public.process_attendance_event(text, text, text, uuid, public.attendance_event_type, bigint, timestamptz, text) to service_role;
grant execute on function public.close_stale_sessions() to service_role;
grant execute on function public.trainers_present() to authenticated;
grant execute on function public.set_device_mapping(uuid, text, uuid) to authenticated;
-- device_heartbeat keeps its existing grants (service_role only).
