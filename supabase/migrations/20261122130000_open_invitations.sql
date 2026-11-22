-- Invitations no longer ask staff for the person's name and contact: the person types them on the link.
-- Loosens one check (invitation_contact_required). submit_registration only compares contacts that were set,
-- so invitations without them already work. A label ("Member invite" / "Trainer invite") fills intended_name.
alter table public.registration_invitations drop constraint if exists invitation_contact_required;

create or replace function public.create_open_invitation(p_type public.registration_type, p_minutes integer default 1440)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare v_actor uuid := (select auth.uid()); v_token text; v_id uuid; v_exp timestamptz;
begin
  if not private.has_any_role(array['OWNER','RECEPTIONIST']::public.app_role[]) then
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
          case when p_type = 'TRAINER' then 'Trainer invite' else 'Member invite' end, 'ACTIVE', v_exp, v_actor)
  returning id into v_id;
  insert into public.audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
  values (v_actor, 'invitation_created', 'registration_invitations', v_id, jsonb_build_object('type', p_type, 'minutes', p_minutes));
  return jsonb_build_object('id', v_id, 'token', v_token, 'expires_at', v_exp);
end;
$$;
revoke all on function public.create_open_invitation(public.registration_type, integer) from public, anon;
grant execute on function public.create_open_invitation(public.registration_type, integer) to authenticated;

-- No placeholder name: the person's name comes only from what they type on the link.
alter table public.registration_invitations drop constraint if exists invitation_name_not_empty;
update public.registration_invitations set intended_name = '' where intended_name in ('Member invite', 'Trainer invite') and status = 'ACTIVE';
do $do$
declare d text;
begin
  d := pg_get_functiondef('public.create_open_invitation(public.registration_type,integer)'::regprocedure);
  d := replace(d, $a$case when p_type = 'TRAINER' then 'Trainer invite' else 'Member invite' end$a$, $b$''$b$);
  execute d;
end
$do$;
