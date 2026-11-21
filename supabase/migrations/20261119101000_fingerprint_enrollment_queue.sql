-- Fingerprint enrollment queue, full member list for the reader, and device management.
--
-- New registration flow: the front desk approves a member's form -> the person joins a queue. On the reader, staff press
-- REGISTER: the reader asks for the next person (claim_next_enrollment), shows the id and name, enrolls the finger as that
-- id and reports back (confirm_fingerprint_enrollment). The id is chosen when the reader asks: the lowest free id from
-- 1 to 999 (the reader's limit). If all 999 are taken, the id of the longest-inactive member is recycled.
-- The registration form no longer reserves an id.
--
-- We never store fingerprint data: only the number the reader bound to the finger.
--
-- Additive: one new table, new functions, two new triggers on registration_requests (they can never block approval or
-- account creation). confirm_fingerprint_enrollment and set_device_mapping are replaced keeping their signatures
-- (live bodies copied; the legacy reservation path is unchanged).

-- 1) Queue ------------------------------------------------------------------------------------------------------------
create table if not exists public.fingerprint_enrollment_queue (
  id uuid primary key default gen_random_uuid(),
  registration_request_id uuid references public.registration_requests(id),
  invitation_id uuid references public.registration_invitations(id),
  member_user_id uuid references auth.users(id),
  display_name text not null check (length(btrim(display_name)) between 1 and 100),
  fingerprint_id integer check (fingerprint_id between 1 and 999),
  status text not null default 'QUEUED' check (status in ('QUEUED', 'CLAIMED', 'ENROLLED', 'LINKED', 'CANCELLED')),
  queued_at timestamptz not null default now(),
  claimed_by_device_id uuid references public.devices(id),
  claimed_at timestamptz,
  enrolled_at timestamptz,
  linked_at timestamptz,
  cancelled_at timestamptz,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  constraint queue_needs_person check (registration_request_id is not null or member_user_id is not null),
  constraint queue_claim_needs_device check (status in ('QUEUED', 'CANCELLED') or (claimed_by_device_id is not null and fingerprint_id is not null)),
  constraint queue_linked_needs_member check (status <> 'LINKED' or member_user_id is not null)
);
create unique index if not exists fp_queue_one_open_per_id on public.fingerprint_enrollment_queue (fingerprint_id)
  where status in ('QUEUED', 'CLAIMED', 'ENROLLED') and fingerprint_id is not null;
create unique index if not exists fp_queue_one_open_per_member on public.fingerprint_enrollment_queue (member_user_id)
  where status in ('QUEUED', 'CLAIMED', 'ENROLLED') and member_user_id is not null;
create unique index if not exists fp_queue_one_open_per_request on public.fingerprint_enrollment_queue (registration_request_id)
  where status in ('QUEUED', 'CLAIMED', 'ENROLLED') and registration_request_id is not null;
create index if not exists fp_queue_fifo on public.fingerprint_enrollment_queue (queued_at, id) where status = 'QUEUED';
alter table public.fingerprint_enrollment_queue enable row level security;
revoke all on table public.fingerprint_enrollment_queue from anon, authenticated;

-- Every queue change takes this lock, so two readers / a reader and the front desk can never pick the same id.
create or replace function private.lock_fingerprint_ids()
returns void
language sql
set search_path = ''
as $$
  select pg_advisory_xact_lock(hashtext('fingerprint_ids'));
$$;

-- Lowest id 1..999 not linked, not held by an open queue entry, not held by a legacy reservation.
create or replace function private.lowest_free_fingerprint_id()
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select min(g)::integer
    from generate_series(1, 999) g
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

-- The id to recycle when 1..999 are all taken: the longest-inactive person (see the rules below), or null.
create or replace function private.pick_recyclable_fingerprint_id()
returns table (fingerprint_id integer, member_user_id uuid)
language sql
stable
security definer
set search_path = ''
as $$
  with today as (select (now() at time zone 'Asia/Kolkata')::date as d),
  cand as (
    select private.fp_int(m.device_member_identifier) as fid, m.member_user_id as uid, min(m.created_at) as mapped_at
      from public.member_device_mappings m
     where m.is_active and private.fp_int(m.device_member_identifier) between 1 and 999
     group by 1, 2
  )
  select c.fid, c.uid
    from cand c, today t
   where not exists (select 1 from public.user_roles r where r.user_id = c.uid and r.role = 'TRAINER' and r.status = 'ACTIVE')
     and not exists (select 1 from public.subscriptions s where s.member_user_id = c.uid
                      and s.status in ('ACTIVE', 'FROZEN', 'SCHEDULED', 'PENDING_PAYMENT'))
     and not exists (select 1 from public.subscriptions s where s.member_user_id = c.uid
                      and s.status <> 'CANCELLED' and s.end_date >= t.d)
     and coalesce((select max(s.end_date) from public.subscriptions s where s.member_user_id = c.uid and s.status <> 'CANCELLED'),
                  (c.mapped_at at time zone 'Asia/Kolkata')::date) < t.d - 30
     and not exists (select 1 from public.attendance_sessions a where a.member_user_id = c.uid and a.status = 'ACTIVE')
     and not exists (select 1 from public.fingerprint_enrollment_queue q
                      where q.fingerprint_id = c.fid and q.status in ('QUEUED', 'CLAIMED', 'ENROLLED'))
   order by
     (exists (select 1 from public.user_roles r where r.user_id = c.uid and r.status = 'ACTIVE')),  -- no active role first
     coalesce((select max(s.end_date) from public.subscriptions s where s.member_user_id = c.uid and s.status <> 'CANCELLED'),
              (c.mapped_at at time zone 'Asia/Kolkata')::date),
     (select max(a.check_in) from public.attendance_sessions a where a.member_user_id = c.uid) nulls first,
     c.fid
   limit 1;
$$;

-- Link a finished enrollment to its account (creates the device mapping). Returns true when linked.
create or replace function private.link_enrollment_entry(p_entry_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  q public.fingerprint_enrollment_queue%rowtype;
  v_user uuid;
begin
  select * into q from public.fingerprint_enrollment_queue where id = p_entry_id for update;
  if not found or q.status <> 'ENROLLED' then
    return false;
  end if;
  v_user := q.member_user_id;
  if v_user is null and q.registration_request_id is not null then
    select rr.auth_user_id into v_user from public.registration_requests rr
     where rr.id = q.registration_request_id and rr.provisioning_status = 'COMPLETED';
  end if;
  if v_user is null or private.person_kind(v_user) is null then
    if v_user is not null and q.member_user_id is null then
      update public.fingerprint_enrollment_queue set member_user_id = v_user where id = q.id;
    end if;
    return false; -- account not ready yet; the provisioning trigger links it later
  end if;

  insert into public.member_device_mappings (device_id, device_member_identifier, member_user_id, is_active)
  values (q.claimed_by_device_id, q.fingerprint_id::text, v_user, true)
  on conflict (device_id, device_member_identifier) do update
    set member_user_id = excluded.member_user_id, is_active = true, revoked_at = null;

  update public.fingerprint_enrollment_queue
     set status = 'LINKED', member_user_id = v_user, linked_at = now(), enrolled_at = coalesce(enrolled_at, now())
   where id = q.id;

  -- Keep a legacy reservation for the same invitation and id in step.
  if q.invitation_id is not null then
    update public.fingerprint_reservations
       set status = 'LINKED', device_id = q.claimed_by_device_id, enrolled_at = coalesce(enrolled_at, now()),
           linked_user_id = v_user, linked_at = now()
     where invitation_id = q.invitation_id and fingerprint_id = q.fingerprint_id and status <> 'LINKED';
  end if;

  insert into public.audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
  values (null, 'fingerprint_linked', 'member_device_mappings', v_user,
          jsonb_build_object('fingerprint_id', q.fingerprint_id, 'device_id', q.claimed_by_device_id, 'queue_entry_id', q.id));
  return true;
end;
$$;

-- Put an approved MEMBER registration in the queue (no-op if it is already there or enrolled the old way).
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
  if not found or rr.status <> 'APPROVED' or rr.registration_type <> 'MEMBER' then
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
   where r.invitation_id = rr.invitation_id and r.status = 'RESERVED' and r.fingerprint_id between 1 and 999
     and not exists (select 1 from public.member_device_mappings m
                      where m.is_active and private.fp_int(m.device_member_identifier) = r.fingerprint_id)
     and not exists (select 1 from public.fingerprint_enrollment_queue q
                      where q.fingerprint_id = r.fingerprint_id and q.status in ('QUEUED', 'CLAIMED', 'ENROLLED'));

  insert into public.fingerprint_enrollment_queue (registration_request_id, invitation_id, member_user_id, display_name, fingerprint_id, created_by)
  values (rr.id, rr.invitation_id, v_user, left(btrim(rr.full_name), 100), v_pref, rr.reviewed_by)
  returning id into v_id;

  insert into public.audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
  values (rr.reviewed_by, 'fingerprint_enrollment_queued', 'fingerprint_enrollment_queue', v_id,
          jsonb_build_object('registration_request_id', rr.id, 'fingerprint_id', v_pref));
  return v_id;
end;
$$;

create or replace function private.on_registration_approved()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  begin
    perform private.enqueue_registration(new.id);
  exception when others then
    raise warning 'fingerprint queue failed for registration %: %', new.id, sqlerrm;
  end;
  return new;
end;
$$;

drop trigger if exists enqueue_fingerprint_after_approval on public.registration_requests;
create trigger enqueue_fingerprint_after_approval
  after insert or update of status on public.registration_requests
  for each row
  when (new.status = 'APPROVED' and new.registration_type = 'MEMBER')
  execute function private.on_registration_approved();

create or replace function private.on_registration_account_ready()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_entry uuid;
begin
  begin
    update public.fingerprint_enrollment_queue
       set member_user_id = new.auth_user_id
     where registration_request_id = new.id and member_user_id is null and status in ('QUEUED', 'CLAIMED', 'ENROLLED');
    select id into v_entry from public.fingerprint_enrollment_queue where registration_request_id = new.id and status = 'ENROLLED';
    if v_entry is not null then
      perform private.link_enrollment_entry(v_entry);
    end if;
  exception when others then
    raise warning 'fingerprint queue link failed for registration %: %', new.id, sqlerrm;
  end;
  return new;
end;
$$;

drop trigger if exists link_queue_fingerprint_after_provision on public.registration_requests;
create trigger link_queue_fingerprint_after_provision
  after update of provisioning_status, auth_user_id on public.registration_requests
  for each row
  when (new.provisioning_status = 'COMPLETED' and new.auth_user_id is not null)
  execute function private.on_registration_account_ready();

revoke all on function private.lock_fingerprint_ids() from public, anon, authenticated;
revoke all on function private.lowest_free_fingerprint_id() from public, anon, authenticated;
revoke all on function private.pick_recyclable_fingerprint_id() from public, anon, authenticated;
revoke all on function private.link_enrollment_entry(uuid) from public, anon, authenticated;
revoke all on function private.enqueue_registration(uuid) from public, anon, authenticated;
revoke all on function private.on_registration_approved() from public, anon, authenticated;
revoke all on function private.on_registration_account_ready() from public, anon, authenticated;

-- 2) Device endpoints (service_role only, called by Edge Functions with the hashed device secret) --------------------

-- REGISTER pressed: give this reader the next person and their id.
create or replace function public.claim_next_enrollment(p_device_identifier text, p_credential_hash text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_dev public.devices%rowtype;
  q public.fingerprint_enrollment_queue%rowtype;
  v_id integer;
  v_old uuid;
  v_recycled boolean := false;
  v_waiting integer;
begin
  select * into v_dev from public.devices where device_identifier = p_device_identifier;
  if not found or v_dev.credential_hash <> p_credential_hash then
    return jsonb_build_object('ok', false, 'code', 'unauthorized');
  end if;
  if v_dev.status <> 'ACTIVE' then
    return jsonb_build_object('ok', false, 'code', 'device_inactive');
  end if;

  perform private.lock_fingerprint_ids();
  update public.devices set last_heartbeat_at = now() where id = v_dev.id;

  -- A claim nobody finished in 10 minutes goes back to the queue, keeping its place and its id.
  update public.fingerprint_enrollment_queue
     set status = 'QUEUED', claimed_by_device_id = null, claimed_at = null
   where status = 'CLAIMED' and claimed_at < now() - interval '10 minutes';

  -- This reader already has someone: return the same person (pressing REGISTER twice is safe).
  select * into q from public.fingerprint_enrollment_queue
   where status = 'CLAIMED' and claimed_by_device_id = v_dev.id
   order by claimed_at limit 1;
  if not found then
    select * into q from public.fingerprint_enrollment_queue
     where status = 'QUEUED' order by queued_at, id limit 1 for update skip locked;
    if not found then
      return jsonb_build_object('ok', true, 'id', null, 'name', null, 'waiting', 0, 'recycled', false);
    end if;

    v_id := q.fingerprint_id;
    if v_id is null then
      v_id := private.lowest_free_fingerprint_id();
    end if;
    if v_id is null then
      select r.fingerprint_id, r.member_user_id into v_id, v_old from private.pick_recyclable_fingerprint_id() r;
      if v_id is null then
        insert into public.audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
        values (null, 'fingerprint_no_free_id', 'fingerprint_enrollment_queue', q.id, jsonb_build_object('device_id', v_dev.id));
        return jsonb_build_object('ok', false, 'code', 'no_free_id');
      end if;
      update public.member_device_mappings
         set is_active = false, revoked_at = now()
       where is_active and private.fp_int(device_member_identifier) = v_id;
      insert into public.audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
      values (null, 'fingerprint_id_recycled', 'member_device_mappings', v_old,
              jsonb_build_object('fingerprint_id', v_id, 'previous_user_id', v_old, 'queue_entry_id', q.id, 'device_id', v_dev.id));
      v_recycled := true;
    end if;

    update public.fingerprint_enrollment_queue
       set status = 'CLAIMED', fingerprint_id = v_id, claimed_by_device_id = v_dev.id, claimed_at = now()
     where id = q.id
    returning * into q;
  end if;

  select count(*) into v_waiting from public.fingerprint_enrollment_queue where status = 'QUEUED';
  return jsonb_build_object('ok', true, 'id', q.fingerprint_id, 'name', left(q.display_name, 24),
                            'waiting', v_waiting, 'recycled', v_recycled);
end;
$$;

-- The reader could not enroll (finger not read, staff cancelled): the person goes to the end of the queue, keeping the id.
create or replace function public.release_enrollment_claim(p_device_identifier text, p_credential_hash text, p_fingerprint_id integer)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_dev public.devices%rowtype;
  v_entry uuid;
begin
  select * into v_dev from public.devices where device_identifier = p_device_identifier;
  if not found or v_dev.credential_hash <> p_credential_hash then
    return jsonb_build_object('ok', false, 'code', 'unauthorized');
  end if;
  if v_dev.status <> 'ACTIVE' then
    return jsonb_build_object('ok', false, 'code', 'device_inactive');
  end if;
  perform private.lock_fingerprint_ids();
  update public.fingerprint_enrollment_queue
     set status = 'QUEUED', claimed_by_device_id = null, claimed_at = null, queued_at = now()
   where status = 'CLAIMED' and claimed_by_device_id = v_dev.id and fingerprint_id = p_fingerprint_id
  returning id into v_entry;
  if v_entry is null then
    return jsonb_build_object('ok', false, 'code', 'not_claimed');
  end if;
  return jsonb_build_object('ok', true, 'status', 'QUEUED');
end;
$$;

-- "I enrolled a finger as ID N". Queue first; then the legacy reservation path (unchanged live body).
create or replace function public.confirm_fingerprint_enrollment(p_device_identifier text, p_credential_hash text, p_fingerprint_id bigint)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_dev public.devices%rowtype;
  r public.fingerprint_reservations%rowtype;
  v_linked boolean := false;
  q public.fingerprint_enrollment_queue%rowtype;   -- added
begin
  select * into v_dev from public.devices where device_identifier = p_device_identifier;
  if not found or v_dev.credential_hash <> p_credential_hash then
    return jsonb_build_object('ok', false, 'code', 'unauthorized');
  end if;
  if v_dev.status <> 'ACTIVE' then
    return jsonb_build_object('ok', false, 'code', 'device_inactive');
  end if;

  -- added: queue path
  perform private.lock_fingerprint_ids();
  select * into q from public.fingerprint_enrollment_queue
   where fingerprint_id = p_fingerprint_id and claimed_by_device_id = v_dev.id and status in ('CLAIMED', 'ENROLLED')
   order by claimed_at desc limit 1 for update;
  if found then
    if q.status = 'CLAIMED' then
      update public.fingerprint_enrollment_queue set status = 'ENROLLED', enrolled_at = now() where id = q.id;
    end if;
    v_linked := private.link_enrollment_entry(q.id);
    update public.devices set last_heartbeat_at = now() where id = v_dev.id;
    return jsonb_build_object('ok', true, 'status', (select status from public.fingerprint_enrollment_queue where id = q.id), 'linked', v_linked);
  end if;
  -- Re-sent after it was already linked: same answer, nothing changes.
  select * into q from public.fingerprint_enrollment_queue
   where fingerprint_id = p_fingerprint_id and claimed_by_device_id = v_dev.id and status = 'LINKED'
   order by linked_at desc limit 1;
  if found and exists (select 1 from public.member_device_mappings m
                        where m.device_id = v_dev.id and m.is_active and m.member_user_id = q.member_user_id
                          and private.fp_int(m.device_member_identifier) = p_fingerprint_id) then
    return jsonb_build_object('ok', true, 'status', 'LINKED', 'linked', true);
  end if;
  -- end added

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
$function$;

-- Full member list for one device.
create or replace function public.device_member_list(p_device_identifier text, p_credential_hash text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_dev public.devices%rowtype;
  v_enforce boolean;
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
  v_members jsonb;
  v_remove jsonb;
  v_entry uuid;
begin
  select * into v_dev from public.devices where device_identifier = p_device_identifier;
  if not found or v_dev.credential_hash <> p_credential_hash then
    return jsonb_build_object('ok', false, 'code', 'unauthorized');
  end if;
  if v_dev.status <> 'ACTIVE' then
    return jsonb_build_object('ok', false, 'code', 'device_inactive');
  end if;
  v_enforce := coalesce((select enforce_membership_expiry from public.device_settings where id = 1), false);

  -- Fingers enrolled before the account existed: link any whose account is ready now (backup for the trigger).
  for v_entry in
    select id from public.fingerprint_enrollment_queue where status = 'ENROLLED' and claimed_by_device_id = v_dev.id
  loop
    perform private.link_enrollment_entry(v_entry);
  end loop;

  with linked as (
    select distinct on (private.fp_int(m.device_member_identifier))
           private.fp_int(m.device_member_identifier) as fid, m.member_user_id
      from public.member_device_mappings m
     where m.device_id = v_dev.id and m.is_active and private.fp_int(m.device_member_identifier) between 1 and 999
     order by private.fp_int(m.device_member_identifier), m.created_at desc
  ), rows_ as (
    select l.fid, left(coalesce(nullif(btrim(p.full_name), ''), 'Member'), 24) as name,
           private.device_access_status(l.member_user_id, v_today) as status
      from linked l
      left join public.profiles p on p.id = l.member_user_id
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', fid, 'name', name, 'status', status,
           'access', status in ('ACTIVE', 'TRAINER') or (not v_enforce and status <> 'BLOCKED')
         ) order by fid), '[]'::jsonb)
    into v_members
    from rows_;

  -- Ids removed from this device, not linked again and not waiting for a new finger. The device may delete these.
  select coalesce(jsonb_agg(x.fid order by x.fid), '[]'::jsonb)
    into v_remove
    from (select distinct private.fp_int(m.device_member_identifier) as fid
            from public.member_device_mappings m
           where m.device_id = v_dev.id and not m.is_active
             and private.fp_int(m.device_member_identifier) between 1 and 999) x
   where not exists (select 1 from public.member_device_mappings a
                      where a.device_id = v_dev.id and a.is_active and private.fp_int(a.device_member_identifier) = x.fid)
     and not exists (select 1 from public.fingerprint_enrollment_queue q
                      where q.fingerprint_id = x.fid and q.status in ('QUEUED', 'CLAIMED', 'ENROLLED'))
     and not exists (select 1 from public.fingerprint_reservations r
                      where r.fingerprint_id = x.fid and r.status = 'ENROLLED');

  update public.devices set last_heartbeat_at = now() where id = v_dev.id;

  return jsonb_build_object('ok', true, 'generated_at', now(), 'enforce_membership_expiry', v_enforce,
                            'count', jsonb_array_length(v_members), 'members', v_members, 'remove', v_remove);
end;
$$;

revoke all on function public.claim_next_enrollment(text, text) from public, anon, authenticated;
revoke all on function public.release_enrollment_claim(text, text, integer) from public, anon, authenticated;
revoke all on function public.device_member_list(text, text) from public, anon, authenticated;
grant execute on function public.claim_next_enrollment(text, text) to service_role;
grant execute on function public.release_enrollment_claim(text, text, integer) to service_role;
grant execute on function public.device_member_list(text, text) to service_role;

-- 3) Staff functions --------------------------------------------------------------------------------------------------

-- Link a fingerprint id by hand (OWNER or RECEPTIONIST). Live body copied; added: id must be 1..999, normalised,
-- refused when the id waits for a new finger or is linked to someone else.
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
  if v_fid is null or v_fid < 1 or v_fid > 999 then   -- changed
    raise exception 'Fingerprint ID must be a number from 1 to 999' using errcode = '22023';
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

-- The enforcement switch and how many linked members it would lock out today.
create or replace function public.get_device_settings()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
  v_linked integer;
  v_without integer;
begin
  if not private.has_any_role(array['OWNER','RECEPTIONIST']::public.app_role[]) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  select count(*), count(*) filter (where private.device_access_status(x.uid, v_today) in ('EXPIRED', 'FROZEN'))
    into v_linked, v_without
    from (select distinct member_user_id as uid from public.member_device_mappings where is_active) x;
  return jsonb_build_object(
    'enforce_membership_expiry', coalesce((select enforce_membership_expiry from public.device_settings where id = 1), false),
    'linked_people', v_linked,
    'linked_without_active_membership', v_without);
end;
$$;

create or replace function public.set_membership_enforcement(p_enabled boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.has_any_role(array['OWNER']::public.app_role[]) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  if p_enabled is null then
    raise exception 'Choose on or off' using errcode = '22023';
  end if;
  insert into public.device_settings (id, enforce_membership_expiry, updated_by, updated_at)
  values (1, p_enabled, (select auth.uid()), now())
  on conflict (id) do update set enforce_membership_expiry = excluded.enforce_membership_expiry,
                                 updated_by = excluded.updated_by, updated_at = excluded.updated_at;
  insert into public.audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
  values ((select auth.uid()), 'membership_enforcement_set', 'device_settings', null, jsonb_build_object('enabled', p_enabled));
end;
$$;

-- The queue: waiting (in order), at the reader, and enrolled but waiting for the account.
create or replace function public.list_enrollment_queue()
returns table (id uuid, queue_position integer, display_name text, fingerprint_id integer, status text,
               member_user_id uuid, device_name text, queued_at timestamptz, claimed_at timestamptz, enrolled_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select q.id,
         case when q.status = 'QUEUED' then (row_number() over (partition by q.status = 'QUEUED' order by q.queued_at, q.id))::integer end,
         q.display_name, q.fingerprint_id, q.status, q.member_user_id, d.device_name, q.queued_at, q.claimed_at, q.enrolled_at
    from public.fingerprint_enrollment_queue q
    left join public.devices d on d.id = q.claimed_by_device_id
   where private.has_any_role(array['OWNER','RECEPTIONIST']::public.app_role[])
     and q.status in ('QUEUED', 'CLAIMED', 'ENROLLED')
   order by case q.status when 'CLAIMED' then 0 when 'QUEUED' then 1 else 2 end, q.queued_at, q.id;
$$;

-- Add an existing member or trainer to the queue (new finger, lost template). Keeps their current id if they have one.
create or replace function public.enqueue_member_for_fingerprint(p_user_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_fid integer;
  v_id uuid;
begin
  if not private.has_any_role(array['OWNER','RECEPTIONIST']::public.app_role[]) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  if private.person_kind(p_user_id) is null then
    raise exception 'That person is not an active member or trainer' using errcode = '22023';
  end if;
  perform private.lock_fingerprint_ids();
  if exists (select 1 from public.fingerprint_enrollment_queue where member_user_id = p_user_id and status in ('QUEUED', 'CLAIMED', 'ENROLLED')) then
    raise exception 'Already in the queue' using errcode = '23505';
  end if;
  select min(private.fp_int(m.device_member_identifier)) into v_fid
    from public.member_device_mappings m
   where m.member_user_id = p_user_id and m.is_active and private.fp_int(m.device_member_identifier) between 1 and 999
     and not exists (select 1 from public.fingerprint_enrollment_queue q
                      where q.fingerprint_id = private.fp_int(m.device_member_identifier) and q.status in ('QUEUED', 'CLAIMED', 'ENROLLED'));

  insert into public.fingerprint_enrollment_queue (member_user_id, display_name, fingerprint_id, created_by)
  values (p_user_id,
          left(coalesce(nullif(btrim((select full_name from public.profiles where id = p_user_id)), ''), 'Member'), 100),
          v_fid, v_actor)
  returning id into v_id;

  insert into public.audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
  values (v_actor, 'fingerprint_enrollment_queued', 'fingerprint_enrollment_queue', v_id,
          jsonb_build_object('member_user_id', p_user_id, 'fingerprint_id', v_fid));
  return v_id;
end;
$$;

create or replace function public.cancel_enrollment_entry(p_entry_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_found uuid;
begin
  if not private.has_any_role(array['OWNER','RECEPTIONIST']::public.app_role[]) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  perform private.lock_fingerprint_ids();
  update public.fingerprint_enrollment_queue
     set status = 'CANCELLED', cancelled_at = now()
   where id = p_entry_id and status in ('QUEUED', 'CLAIMED', 'ENROLLED')
  returning id into v_found;
  if v_found is null then
    raise exception 'Not in the queue any more' using errcode = 'P0002';
  end if;
  insert into public.audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
  values ((select auth.uid()), 'fingerprint_enrollment_cancelled', 'fingerprint_enrollment_queue', p_entry_id, '{}'::jsonb);
end;
$$;

revoke all on function public.set_device_status(uuid, public.device_status) from public, anon;
revoke all on function public.get_device_settings() from public, anon;
revoke all on function public.set_membership_enforcement(boolean) from public, anon;
revoke all on function public.list_enrollment_queue() from public, anon;
revoke all on function public.enqueue_member_for_fingerprint(uuid) from public, anon;
revoke all on function public.cancel_enrollment_entry(uuid) from public, anon;
grant execute on function public.set_device_status(uuid, public.device_status) to authenticated;
grant execute on function public.get_device_settings() to authenticated;
grant execute on function public.set_membership_enforcement(boolean) to authenticated;
grant execute on function public.list_enrollment_queue() to authenticated;
grant execute on function public.enqueue_member_for_fingerprint(uuid) to authenticated;
grant execute on function public.cancel_enrollment_entry(uuid) to authenticated;

-- 4) Backfill: members already approved whose account is not created yet join the queue. -------------------------------
do $$
declare
  v_req uuid;
begin
  for v_req in
    select id from public.registration_requests
     where status = 'APPROVED' and registration_type = 'MEMBER' and provisioning_status <> 'COMPLETED'
     order by reviewed_at nulls last, submitted_at
  loop
    perform private.enqueue_registration(v_req);
  end loop;
end $$;
