-- Fingerprint number per registration, for the Registrations screen.
-- Before this, the screen only read the old fingerprint_reservations table, so registrations made with the
-- waiting-line flow (ids given at approval) showed no number at all.
-- Read only. Owner and front desk only. Adds one function; changes nothing else.
--
--   state: QUEUED / CLAIMED / ENROLLED  (still in the waiting line)
--          LINKED                       (on the key board: member_device_mappings, active)

create or replace function public.list_registration_fingerprints()
returns table (registration_request_id uuid, fingerprint_id integer, state text)
language sql
stable
security definer
set search_path to ''
as $$
  select q.registration_request_id, q.fingerprint_id, q.status
    from public.fingerprint_enrollment_queue q
   where private.has_any_role(array['OWNER','RECEPTIONIST']::public.app_role[])
     and q.registration_request_id is not null
     and q.status in ('QUEUED', 'CLAIMED', 'ENROLLED')
  union all
  select rr.id, min(private.fp_int(m.device_member_identifier)), 'LINKED'
    from public.registration_requests rr
    join public.member_device_mappings m on m.member_user_id = rr.auth_user_id and m.is_active
   where private.has_any_role(array['OWNER','RECEPTIONIST']::public.app_role[])
     and rr.provisioning_status = 'COMPLETED'
     and private.fp_int(m.device_member_identifier) is not null
   group by rr.id;
$$;

revoke all on function public.list_registration_fingerprints() from public, anon;
grant execute on function public.list_registration_fingerprints() to authenticated;
