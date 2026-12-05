-- Trainers may create MEMBER invite links (owner request, 2026-12-05: "Add a member" on the trainer dashboard).
-- Only the first role check changes; everything else is the live body. Trainers still cannot invite a trainer,
-- and approval stays with the owner and the front desk.
create or replace function public.create_open_invitation(p_type public.registration_type, p_minutes integer default 1440)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare v_actor uuid := (select auth.uid()); v_token text; v_id uuid; v_exp timestamptz;
begin
  if not private.has_any_role(array['OWNER','RECEPTIONIST','TRAINER']::public.app_role[]) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  if p_type = 'TRAINER' and not private.has_any_role(array['OWNER']::public.app_role[]) then
    raise exception 'Only the owner can invite a trainer' using errcode = '42501';
  end if;
  if p_minutes is null or p_minutes < 15 or p_minutes > 10080 then
    raise exception 'The link must last between 15 minutes and 7 days' using errcode = '22023';
  end if;
  v_token := encode(extensions.gen_random_bytes(32), 'hex');
  v_exp := now() + make_interval(mins => p_minutes);
  insert into public.registration_invitations (token_hash, registration_type, intended_name, status, expires_at, created_by)
  values (encode(sha256(convert_to(v_token, 'UTF8')), 'hex'), p_type,
          '', 'ACTIVE', v_exp, v_actor)
  returning id into v_id;
  insert into public.audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
  values (v_actor, 'invitation_created', 'registration_invitations', v_id, jsonb_build_object('type', p_type, 'minutes', p_minutes));
  return jsonb_build_object('id', v_id, 'token', v_token, 'expires_at', v_exp);
end;
$$;
revoke all on function public.create_open_invitation(public.registration_type, integer) from public, anon;
grant execute on function public.create_open_invitation(public.registration_type, integer) to authenticated;
