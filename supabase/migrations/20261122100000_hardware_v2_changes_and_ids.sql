-- Hardware v2 (docs/architecture.png + the owner's spec of 22 Nov 2026).
--  * Every device endpoint returns "changes": fingerprint ids whose name or status letter changed since that reader's
--    last call. Letters: a active, b blocked, f frozen, e expired. Trainers are a or e (removed by the owner).
--  * Owner flag "multiple entries a day": device_settings.allow_multiple_entries (sent as multi 1/0). When off, a second
--    ENTRY on the same day (device date) is rejected with already_visited_today.
--  * Fingerprint ids are 0..999 and are given at approval (members and trainers). When all are taken, the id of the
--    member whose membership expired longest ago is reused.
-- Existing functions keep their signatures; bodies are copied from the latest migrations and edited where marked "v2".

alter table public.device_settings add column if not exists allow_multiple_entries boolean not null default true;

alter table public.fingerprint_enrollment_queue drop constraint if exists fingerprint_enrollment_queue_fingerprint_id_check;
alter table public.fingerprint_enrollment_queue add constraint fingerprint_enrollment_queue_fingerprint_id_check check (fingerprint_id between 0 and 999);

-- What each reader was last told, so every call returns only what changed.
create table if not exists public.device_member_snapshot (
  device_id uuid not null references public.devices (id) on delete cascade,
  fingerprint_id integer not null check (fingerprint_id between 0 and 999),
  name text not null,
  status char(1) not null check (status in ('a', 'b', 'f', 'e')),
  primary key (device_id, fingerprint_id)
);
alter table public.device_member_snapshot enable row level security;
revoke all on table public.device_member_snapshot from anon, authenticated;

-- Status letter for one person on a date.
create or replace function private.device_status_letter(p_user uuid, p_date date)
returns char(1)
language sql stable security definer set search_path = ''
as $$
  select (case
    when exists (select 1 from public.user_roles where user_id = p_user and role = 'TRAINER' and status = 'ACTIVE') then 'a'
    when exists (select 1 from public.user_roles where user_id = p_user and role = 'TRAINER')
     and not exists (select 1 from public.user_roles where user_id = p_user and role = 'MEMBER') then 'e'
    when not exists (select 1 from public.user_roles where user_id = p_user and role = 'MEMBER' and status = 'ACTIVE')
      or exists (select 1 from public.member_archive where member_user_id = p_user) then 'b'
    when exists (select 1 from public.subscriptions s where s.member_user_id = p_user and s.status in ('ACTIVE', 'SCHEDULED')
                  and p_date between s.start_date and s.end_date) then 'a'
    when exists (select 1 from public.subscriptions s where s.member_user_id = p_user and s.status = 'FROZEN') then 'f'
    when not exists (select 1 from public.subscriptions s where s.member_user_id = p_user and s.status <> 'CANCELLED') then 'a'
    else 'e'
  end)::char(1);
$$;
revoke all on function private.device_status_letter(uuid, date) from public, anon, authenticated;

-- Everyone this reader should know: linked fingers, plus fingers enrolled before the account existed (status a).
create or replace function private.device_rows(p_device uuid)
returns table (fid integer, name text, status char(1), inside boolean, tlli timestamptz)
language sql stable security definer set search_path = ''
as $$
  with today as (select (now() at time zone 'Asia/Kolkata')::date as d),
  linked as (
    select distinct on (private.fp_int(m.device_member_identifier)) private.fp_int(m.device_member_identifier) as fid, m.member_user_id as uid
      from public.member_device_mappings m
     where m.device_id = p_device and m.is_active and private.fp_int(m.device_member_identifier) between 0 and 999
     order by private.fp_int(m.device_member_identifier), m.created_at desc
  )
  select l.fid, left(coalesce(nullif(btrim(p.full_name), ''), 'Member'), 24), private.device_status_letter(l.uid, t.d),
         exists (select 1 from public.attendance_sessions a where a.member_user_id = l.uid and a.status = 'ACTIVE'),
         (select max(a.check_in) from public.attendance_sessions a where a.member_user_id = l.uid)
    from linked l cross join today t left join public.profiles p on p.id = l.uid
  union all
  select q.fingerprint_id, left(q.display_name, 24), 'a'::char(1), false, null::timestamptz
    from public.fingerprint_enrollment_queue q
   where q.status = 'ENROLLED' and q.claimed_by_device_id = p_device and q.fingerprint_id is not null;
$$;
revoke all on function private.device_rows(uuid) from public, anon, authenticated;

-- Diff against what this reader was last told, store the new state, return { multi, changes, removed }.
create or replace function private.device_take_changes(p_device uuid)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare v_changes jsonb; v_removed jsonb; v_now jsonb;
begin
  select coalesce(jsonb_agg(jsonb_build_object('fid', fid, 'name', name, 'status', status)), '[]'::jsonb) into v_now
    from (select distinct on (fid) fid, name, status from private.device_rows(p_device) order by fid) r;
  select coalesce(jsonb_agg(jsonb_build_object('id', (n->>'fid')::int, 'name', n->>'name', 'status', n->>'status') order by (n->>'fid')::int), '[]'::jsonb)
    into v_changes
    from jsonb_array_elements(v_now) n
    left join public.device_member_snapshot s on s.device_id = p_device and s.fingerprint_id = (n->>'fid')::int
   where s.fingerprint_id is null or s.status <> (n->>'status') or s.name <> (n->>'name');
  select coalesce(jsonb_agg(s.fingerprint_id order by s.fingerprint_id), '[]'::jsonb) into v_removed
    from public.device_member_snapshot s
   where s.device_id = p_device
     and not exists (select 1 from jsonb_array_elements(v_now) n where (n->>'fid')::int = s.fingerprint_id);
  delete from public.device_member_snapshot where device_id = p_device;
  insert into public.device_member_snapshot (device_id, fingerprint_id, name, status)
  select p_device, (n->>'fid')::int, n->>'name', n->>'status' from jsonb_array_elements(v_now) n;
  return jsonb_build_object('multi', case when coalesce((select allow_multiple_entries from public.device_settings where id = 1), true) then 1 else 0 end,
                            'changes', v_changes, 'removed', v_removed);
end;
$$;
revoke all on function private.device_take_changes(uuid) from public, anon, authenticated;

-- Endpoints 2 and 3 call this after their own work: { ok, multi, changes, removed } for this reader.
create or replace function public.device_changes(p_device_identifier text, p_credential_hash text)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare v_dev public.devices%rowtype;
begin
  select * into v_dev from public.devices where device_identifier = p_device_identifier;
  if not found or v_dev.credential_hash <> p_credential_hash then return jsonb_build_object('ok', false, 'code', 'unauthorized'); end if;
  if v_dev.status <> 'ACTIVE' then return jsonb_build_object('ok', false, 'code', 'device_inactive'); end if;
  return jsonb_build_object('ok', true) || private.device_take_changes(v_dev.id);
end;
$$;
revoke all on function public.device_changes(text, text) from public, anon, authenticated;
grant execute on function public.device_changes(text, text) to service_role;

-- Endpoint 1 (boot): the whole list (id, name, status letter, in, tlli) + multi; resets this reader's snapshot.
create or replace function public.device_member_list(p_device_identifier text, p_credential_hash text)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare v_dev public.devices%rowtype; v_entry uuid; v_members jsonb; v_sync jsonb;
begin
  select * into v_dev from public.devices where device_identifier = p_device_identifier;
  if not found or v_dev.credential_hash <> p_credential_hash then return jsonb_build_object('ok', false, 'code', 'unauthorized'); end if;
  if v_dev.status <> 'ACTIVE' then return jsonb_build_object('ok', false, 'code', 'device_inactive'); end if;
  for v_entry in select id from public.fingerprint_enrollment_queue where status = 'ENROLLED' and claimed_by_device_id = v_dev.id loop
    perform private.link_enrollment_entry(v_entry);
  end loop;
  select coalesce(jsonb_agg(jsonb_build_object('id', fid, 'name', name, 'status', status, 'in', inside,
           'tlli', case when tlli is null then null else to_char(tlli at time zone 'Asia/Kolkata', 'YYYY-MM-DD HH24:MI:SS') end) order by fid), '[]'::jsonb)
    into v_members from private.device_rows(v_dev.id);
  v_sync := private.device_take_changes(v_dev.id);
  update public.devices set last_heartbeat_at = now() where id = v_dev.id;
  return jsonb_build_object('ok', true, 'generated_at', now(), 'multi', v_sync->'multi', 'count', jsonb_array_length(v_members),
                            'members', v_members, 'removed', v_sync->'removed');
end;
$$;
revoke all on function public.device_member_list(text, text) from public, anon, authenticated;
grant execute on function public.device_member_list(text, text) to service_role;

-- Owner switch for "more than one visit a day".
create or replace function public.set_multiple_entries(p_allowed boolean)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not private.has_any_role(array['OWNER']::public.app_role[]) then raise exception 'Not authorized' using errcode = '42501'; end if;
  update public.device_settings set allow_multiple_entries = coalesce(p_allowed, true) where id = 1;
  insert into public.audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
  values ((select auth.uid()), 'device_multiple_entries_set', 'device_settings', null, jsonb_build_object('allowed', p_allowed));
end;
$$;
revoke all on function public.set_multiple_entries(boolean) from public, anon;
grant execute on function public.set_multiple_entries(boolean) to authenticated;

create or replace function public.get_multiple_entries()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select case when private.has_any_role(array['OWNER','RECEPTIONIST']::public.app_role[])
              then coalesce((select allow_multiple_entries from public.device_settings where id = 1), true) end;
$$;
revoke all on function public.get_multiple_entries() from public, anon;
grant execute on function public.get_multiple_entries() to authenticated;

-- Ids are 0..999 now.
create or replace function private.lowest_free_fingerprint_id()
returns integer
language sql stable security definer set search_path = ''
as $$
  select min(g)::integer
    from generate_series(0, 999) g
   where g not in (
           select private.fp_int(m.device_member_identifier) from public.member_device_mappings m
            where m.is_active and private.fp_int(m.device_member_identifier) is not null
           union all
           select q.fingerprint_id from public.fingerprint_enrollment_queue q
            where q.status in ('QUEUED', 'CLAIMED', 'ENROLLED') and q.fingerprint_id is not null
           union all
           select r.fingerprint_id::integer from public.fingerprint_reservations r
            where r.status in ('RESERVED', 'ENROLLED') and r.fingerprint_id <= 999
         );
$$;

-- When 0..999 are all taken: the member whose membership expired first (longest away). Never a trainer, never
-- anyone with a current, frozen, scheduled or unpaid plan, never someone inside right now.
create or replace function private.pick_recyclable_fingerprint_id()
returns table (fingerprint_id integer, member_user_id uuid)
language sql stable security definer set search_path = ''
as $$
  with today as (select (now() at time zone 'Asia/Kolkata')::date as d),
  cand as (
    select private.fp_int(m.device_member_identifier) as fid, m.member_user_id as uid
      from public.member_device_mappings m
     where m.is_active and private.fp_int(m.device_member_identifier) between 0 and 999
     group by 1, 2
  )
  select c.fid, c.uid
    from cand c, today t
   where not exists (select 1 from public.user_roles r where r.user_id = c.uid and r.role = 'TRAINER' and r.status = 'ACTIVE')
     and exists (select 1 from public.subscriptions s where s.member_user_id = c.uid and s.status <> 'CANCELLED')
     and not exists (select 1 from public.subscriptions s where s.member_user_id = c.uid
                      and (s.status in ('ACTIVE', 'FROZEN', 'SCHEDULED', 'PENDING_PAYMENT') or (s.status <> 'CANCELLED' and s.end_date >= t.d)))
     and not exists (select 1 from public.attendance_sessions a where a.member_user_id = c.uid and a.status = 'ACTIVE')
     and not exists (select 1 from public.fingerprint_enrollment_queue q
                      where q.fingerprint_id = c.fid and q.status in ('QUEUED', 'CLAIMED', 'ENROLLED'))
   order by (select max(s.end_date) from public.subscriptions s where s.member_user_id = c.uid and s.status <> 'CANCELLED'),
            (select max(a.check_in) from public.attendance_sessions a where a.member_user_id = c.uid) nulls first,
            c.fid
   limit 1;
$$;

-- Take an id now (caller holds private.lock_fingerprint_ids()): lowest free, else recycle (revoking the old links).
create or replace function private.take_fingerprint_id(p_actor uuid)
returns integer
language plpgsql security definer set search_path = ''
as $$
declare v_id integer; v_old uuid;
begin
  v_id := private.lowest_free_fingerprint_id();
  if v_id is not null then return v_id; end if;
  select r.fingerprint_id, r.member_user_id into v_id, v_old from private.pick_recyclable_fingerprint_id() r;
  if v_id is null then
    insert into public.audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
    values (p_actor, 'fingerprint_no_free_id', 'fingerprint_enrollment_queue', null, '{}'::jsonb);
    return null; -- claim_next_enrollment tries again when the reader asks
  end if;
  update public.member_device_mappings set is_active = false, revoked_at = now()
   where is_active and private.fp_int(device_member_identifier) = v_id;
  insert into public.audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
  values (p_actor, 'fingerprint_id_recycled', 'member_device_mappings', v_old, jsonb_build_object('fingerprint_id', v_id, 'previous_user_id', v_old));
  return v_id;
end;
$$;
revoke all on function private.take_fingerprint_id(uuid) from public, anon, authenticated;

create or replace function private.enqueue_registration(p_request_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  rr public.registration_requests%rowtype;
  v_pref integer;
  v_user uuid;
  v_id uuid;
begin
  select * into rr from public.registration_requests where id = p_request_id;
  if not found or rr.status <> 'APPROVED' or rr.registration_type not in ('MEMBER', 'TRAINER') then
    return null;
  end if;
  perform private.lock_fingerprint_ids();
  if exists (select 1 from public.fingerprint_enrollment_queue
              where registration_request_id = rr.id and status in ('QUEUED', 'CLAIMED', 'ENROLLED', 'LINKED')) then
    return null;
  end if;
  if exists (select 1 from public.fingerprint_reservations where invitation_id = rr.invitation_id and status in ('ENROLLED', 'LINKED')) then
    return null; -- finger already enrolled with the old flow
  end if;
  v_user := case when rr.provisioning_status = 'COMPLETED' then rr.auth_user_id end;
  if v_user is not null and exists (select 1 from public.member_device_mappings where member_user_id = v_user and is_active) then
    return null;
  end if;

  -- The id the old form showed this person, if it is still free.
  select r.fingerprint_id::integer into v_pref
    from public.fingerprint_reservations r
   where r.invitation_id = rr.invitation_id and r.status = 'RESERVED' and r.fingerprint_id between 0 and 999
     and not exists (select 1 from public.member_device_mappings m
                      where m.is_active and private.fp_int(m.device_member_identifier) = r.fingerprint_id)
     and not exists (select 1 from public.fingerprint_enrollment_queue q
                      where q.fingerprint_id = r.fingerprint_id and q.status in ('QUEUED', 'CLAIMED', 'ENROLLED'));

  -- v2: the id is given at approval (lowest free 0..999, else the longest-expired member's id).
  if v_pref is null then
    v_pref := private.take_fingerprint_id(rr.reviewed_by);
  end if;
  insert into public.fingerprint_enrollment_queue (registration_request_id, invitation_id, member_user_id, display_name, fingerprint_id, created_by)
  values (rr.id, rr.invitation_id, v_user, left(btrim(rr.full_name), 100), v_pref, rr.reviewed_by)
  returning id into v_id;

  insert into public.audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
  values (rr.reviewed_by, 'fingerprint_enrollment_queued', 'fingerprint_enrollment_queue', v_id,
          jsonb_build_object('registration_request_id', rr.id, 'fingerprint_id', v_pref));
  return v_id;
end;
$$;

drop trigger if exists enqueue_fingerprint_after_approval on public.registration_requests;
create trigger enqueue_fingerprint_after_approval
  after insert or update of status on public.registration_requests
  for each row
  when (new.status = 'APPROVED' and new.registration_type in ('MEMBER', 'TRAINER'))
  execute function private.on_registration_approved();

create or replace function public.set_device_mapping(p_device_id uuid, p_identifier text, p_member_user_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_actor uuid := (select auth.uid());
  v_fid integer := private.fp_int(p_identifier);   -- added
begin
  if not private.has_any_role(array['OWNER','RECEPTIONIST']::public.app_role[]) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  if v_fid is null or v_fid < 0 or v_fid > 999 then   -- v2: 0..999
    raise exception 'Fingerprint ID must be a number from 0 to 999' using errcode = '22023';
  end if;
  if not exists (select 1 from public.devices where id = p_device_id) then
    raise exception 'Device not found' using errcode = 'P0002';
  end if;
  if private.person_kind(p_member_user_id) is null then
    raise exception 'That person is not an active member or trainer' using errcode = '22023';
  end if;
  -- added
  perform private.lock_fingerprint_ids();
  if exists (select 1 from public.fingerprint_enrollment_queue
              where fingerprint_id = v_fid and status in ('QUEUED', 'CLAIMED', 'ENROLLED')
                and member_user_id is distinct from p_member_user_id) then
    raise exception 'That fingerprint ID is waiting for a new registration' using errcode = '23505';
  end if;
  if exists (select 1 from public.member_device_mappings
              where is_active and private.fp_int(device_member_identifier) = v_fid and member_user_id <> p_member_user_id) then
    raise exception 'That fingerprint ID is linked to someone else. Remove that link first' using errcode = '23505';
  end if;

  insert into public.member_device_mappings (device_id, device_member_identifier, member_user_id, is_active, created_by)
  values (p_device_id, v_fid::text, p_member_user_id, true, v_actor)
  on conflict (device_id, device_member_identifier) do update
    set member_user_id = excluded.member_user_id, is_active = true, revoked_at = null, created_by = v_actor;

  insert into public.audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
  values (v_actor, 'device_mapping_set', 'member_device_mappings', p_member_user_id,
          jsonb_build_object('device_id', p_device_id, 'identifier', v_fid::text));
end;
$function$;

-- Activate / deactivate / revoke a device (OWNER). REVOKED is final.
create or replace function public.set_device_status(p_device_id uuid, p_status public.device_status)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old public.device_status;
begin
  if not private.has_any_role(array['OWNER']::public.app_role[]) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  select status into v_old from public.devices where id = p_device_id for update;
  if not found then
    raise exception 'Device not found' using errcode = 'P0002';
  end if;
  if v_old = 'REVOKED' then
    raise exception 'A revoked device cannot be turned back on. Register a new one' using errcode = '22023';
  end if;
  if p_status is null or v_old = p_status then
    return;
  end if;
  update public.devices set status = p_status where id = p_device_id;
  insert into public.audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
  values ((select auth.uid()), 'device_status_changed', 'devices', p_device_id, jsonb_build_object('from', v_old, 'to', p_status));
end;
$$;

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
    -- v2: owner's "one visit a day" rule (device_settings.allow_multiple_entries = false), judged on the device's date.
    elsif not coalesce((select allow_multiple_entries from public.device_settings where id = 1), true)
      and exists (select 1 from public.attendance_sessions s
                   where s.member_user_id = v_member
                     and (s.check_in at time zone 'Asia/Kolkata')::date = (v_ts at time zone 'Asia/Kolkata')::date) then
      v_status := 'REJECTED'; v_reason := 'already_visited_today';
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
