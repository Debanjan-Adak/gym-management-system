-- The fingerprint queue only holds people still waiting: a linked entry is deleted (the link lives in
-- member_device_mappings, the history in audit_logs). confirm_fingerprint_enrollment answers from the mapping instead of
-- the old LINKED row, and returns registration_request_id so the endpoint can create the account at ACK time.
-- In-place edits of the live bodies (anchors checked; re-running is a no-op).
do $do$
declare d text;
begin
  -- 1) link_enrollment_entry: delete instead of marking LINKED.
  d := pg_get_functiondef('private.link_enrollment_entry(uuid)'::regprocedure);
  if position('delete from public.fingerprint_enrollment_queue where id = q.id' in d) = 0 then
    if position($a$     set status = 'LINKED', member_user_id = v_user, linked_at = now(), enrolled_at = coalesce(enrolled_at, now())$a$ in d) = 0 then
      raise exception 'link anchor not found';
    end if;
    d := replace(d, $a$  update public.fingerprint_enrollment_queue
     set status = 'LINKED', member_user_id = v_user, linked_at = now(), enrolled_at = coalesce(enrolled_at, now())
   where id = q.id;$a$, $b$  delete from public.fingerprint_enrollment_queue where id = q.id; -- v2: linked people leave the queue$b$);
    execute d;
  end if;

  -- 2) confirm_fingerprint_enrollment: status after linking, idempotent re-send, request id for account creation.
  d := pg_get_functiondef('public.confirm_fingerprint_enrollment(text,text,bigint)'::regprocedure);
  if position('registration_request_id' in d) = 0 then
    if position($a$return jsonb_build_object('ok', true, 'status', (select status from public.fingerprint_enrollment_queue where id = q.id), 'linked', v_linked);$a$ in d) = 0 then
      raise exception 'confirm anchor not found';
    end if;
    d := replace(d, $a$return jsonb_build_object('ok', true, 'status', (select status from public.fingerprint_enrollment_queue where id = q.id), 'linked', v_linked);$a$,
      $b$return jsonb_build_object('ok', true, 'status', case when v_linked then 'LINKED' else 'ENROLLED' end, 'linked', v_linked,
                                'registration_request_id', case when v_linked then null else q.registration_request_id end);$b$);
    d := replace(d, $a$  select * into q from public.fingerprint_enrollment_queue
   where fingerprint_id = p_fingerprint_id and claimed_by_device_id = v_dev.id and status = 'LINKED'
   order by linked_at desc limit 1;
  if found and exists (select 1 from public.member_device_mappings m
                        where m.device_id = v_dev.id and m.is_active and m.member_user_id = q.member_user_id
                          and private.fp_int(m.device_member_identifier) = p_fingerprint_id) then$a$,
      $b$  if exists (select 1 from public.member_device_mappings m
              where m.device_id = v_dev.id and m.is_active and private.fp_int(m.device_member_identifier) = p_fingerprint_id) then$b$);
    execute d;
  end if;
end
$do$;

-- 3) Rows already linked leave the queue too.
delete from public.fingerprint_enrollment_queue where status = 'LINKED';

-- Account creation at ACK time (hardware-enrollment, service role) reuses an existing login for the same email instead
-- of failing with "already registered".
create or replace function public.service_auth_user_by_email(p_email text)
returns uuid
language sql stable security definer set search_path = ''
as $$
  select id from auth.users where lower(email) = lower(btrim(p_email)) limit 1;
$$;
revoke all on function public.service_auth_user_by_email(text) from public, anon, authenticated;
grant execute on function public.service_auth_user_by_email(text) to service_role;
