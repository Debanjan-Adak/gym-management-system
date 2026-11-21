-- Device access rules for the fingerprint reader (the member list and enrollment queue are in 20261119101000).
--
-- 1) device_settings: one row with the "enforce membership expiry" switch (default OFF). While it is OFF the reader
--    lets every active member and trainer in, exactly as before. Owner turns it on in Devices.
-- 2) private.device_access_status(user, date): TRAINER | BLOCKED | ACTIVE | FROZEN | EXPIRED. Compares dates, not
--    only the subscription status, because the nightly job flips ACTIVE -> EXPIRED a few minutes after midnight.
-- 3) process_attendance_event: same signature. Changes: the credential is checked before the device row is locked,
--    the tapped id is normalised ("007" -> "7"), and when enforcement is ON an ENTRY is rejected for an expired
--    (membership_expired) or frozen (membership_frozen) member. EXIT is always accepted.
-- 4) Grant hygiene on six tables: anon/authenticated never need TRUNCATE, REFERENCES or TRIGGER.
--
-- Additive: one new table, two private helpers; one function replaced keeping its signature.

-- 1) Settings -------------------------------------------------------------------------------------------------------
create table if not exists public.device_settings (
  id smallint primary key default 1 check (id = 1),
  enforce_membership_expiry boolean not null default false,
  updated_by uuid references auth.users(id),
  updated_at timestamptz not null default now()
);
alter table public.device_settings enable row level security;
revoke all on table public.device_settings from anon, authenticated;
insert into public.device_settings (id) values (1) on conflict (id) do nothing;

-- Fingerprint id text -> number (null when it is not a plain number). "007" -> 7.
create or replace function private.fp_int(p text)
returns integer
language sql
immutable
set search_path = ''
as $$
  select case when btrim(p) ~ '^[0-9]{1,9}$' then btrim(p)::integer end;
$$;
revoke all on function private.fp_int(text) from public, anon, authenticated;

-- 2) Access status ---------------------------------------------------------------------------------------------------
create or replace function private.device_access_status(p_user uuid, p_date date)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when exists (select 1 from public.user_roles where user_id = p_user and role = 'TRAINER' and status = 'ACTIVE') then 'TRAINER'
    when not exists (select 1 from public.user_roles where user_id = p_user and role = 'MEMBER' and status = 'ACTIVE') then 'BLOCKED'
    when exists (select 1 from public.subscriptions s
                  where s.member_user_id = p_user and s.status in ('ACTIVE', 'SCHEDULED')
                    and p_date between s.start_date and s.end_date) then 'ACTIVE'
    when exists (select 1 from public.subscriptions s where s.member_user_id = p_user and s.status = 'FROZEN') then 'FROZEN'
    else 'EXPIRED'
  end;
$$;
revoke all on function private.device_access_status(uuid, date) from public, anon, authenticated;

-- 3) Attendance (copied from the live body; changes marked "changed") ---------------------------------------------------
create or replace function public.process_attendance_event(p_device_identifier text, p_credential_hash text, p_member_identifier text, p_event_id uuid DEFAULT NULL::uuid, p_event_type public.attendance_event_type DEFAULT NULL::public.attendance_event_type, p_sequence bigint DEFAULT NULL::bigint, p_device_ts timestamp with time zone DEFAULT NULL::timestamp with time zone, p_payload_hash text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
  v_ident text;     -- changed: normalised id
  v_access text;    -- changed
begin
  -- changed: check the credential without a lock, then lock the device row.
  select * into v_dev from public.devices where device_identifier = p_device_identifier;
  if not found or v_dev.credential_hash <> p_credential_hash then
    return jsonb_build_object('ok', false, 'code', 'unauthorized');
  end if;
  select * into v_dev from public.devices where id = v_dev.id for update;
  if v_dev.status <> 'ACTIVE' then
    return jsonb_build_object('ok', false, 'code', 'device_inactive');
  end if;
  if v_ts > now() + interval '5 minutes' or v_ts < now() - interval '7 days' then
    return jsonb_build_object('ok', false, 'code', 'bad_timestamp');
  end if;

  -- changed: "007" and "7" are the same id.
  v_ident := coalesce(private.fp_int(p_member_identifier)::text, btrim(p_member_identifier));

  perform public.close_stale_sessions();

  v_event_id := coalesce(p_event_id, md5(v_dev.id::text || '|' || v_ident || '|' || v_ts::text)::uuid);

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
   where m.device_id = v_dev.id and m.is_active
     and (m.device_member_identifier = v_ident or private.fp_int(m.device_member_identifier)::text = v_ident)
   limit 1;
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
    (v_event_id, v_dev.id, v_ident, v_member, v_type, v_seq, v_ts, p_payload_hash, 'RECEIVED')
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
    -- changed: membership check, only when the owner switched it on. EXIT is never blocked.
    if coalesce((select enforce_membership_expiry from public.device_settings where id = 1), false) then
      v_access := private.device_access_status(v_member, (v_ts at time zone 'Asia/Kolkata')::date);
    end if;
    if v_access = 'EXPIRED' then
      v_status := 'REJECTED'; v_reason := 'membership_expired';
    elsif v_access = 'FROZEN' then
      v_status := 'REJECTED'; v_reason := 'membership_frozen';
    elsif exists (select 1 from public.attendance_sessions where member_user_id = v_member and status = 'ACTIVE') then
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
$function$;

-- 4) Grant hygiene ---------------------------------------------------------------------------------------------------
revoke truncate, references, trigger on table
  public.fingerprint_reservations, public.equipment_costs, public.payment_refunds,
  public.subscription_freezes, public.subscription_freeze_history, public.trainer_settings
from anon, authenticated;
