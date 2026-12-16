-- Only the owner and front desk may set a member's photo; front desk search also matches the fingerprint ID.
-- In-place edits of the live bodies (anchors checked; re-running is a no-op).
do $do$
declare d text;
begin
  d := pg_get_functiondef('public.set_my_details(date,text)'::regprocedure);
  if position('Photo is set at the front desk' in d) = 0 then
    if position('update public.profiles set date_of_birth' in d) = 0 then raise exception 'set_my_details anchor not found'; end if;
    d := replace(d, 'update public.profiles set date_of_birth', $b$if private.has_any_role(array['MEMBER']::public.app_role[])
     and not private.has_any_role(array['OWNER','RECEPTIONIST']::public.app_role[])
     and v_path is distinct from (select p.avatar_path from public.profiles p where p.id = v_actor) then
    raise exception 'Photo is set at the front desk' using errcode = '42501';
  end if;
  update public.profiles set date_of_birth$b$);
    execute d;
  end if;

  d := pg_get_functiondef('public.staff_member_search(text)'::regprocedure);
  if position('member_device_mappings' in d) = 0 then
    if position('or p.phone ilike v_q' in d) = 0 then raise exception 'staff_member_search anchor not found'; end if;
    d := replace(d, 'or p.phone ilike v_q', $b$or p.phone ilike v_q
         or exists (select 1 from public.member_device_mappings m where m.member_user_id = ur.user_id and m.is_active
                    and m.device_member_identifier = regexp_replace(btrim(p_query), '^id\s*', '', 'i'))$b$);
    execute d;
  end if;
end
$do$;
