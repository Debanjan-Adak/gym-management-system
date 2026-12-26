-- The owner sets or removes the photo of someone on the team. Until now a trainer or receptionist could only set their own
-- (set_my_details), and staff_set_member_details refuses anyone who is not a member.
create function public.owner_set_staff_photo(p_user uuid, p_avatar_path text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := (select auth.uid());
  v_path text := nullif(btrim(coalesce(p_avatar_path, '')), '');
begin
  if v_actor is null or not private.has_any_role(array['OWNER']::public.app_role[]) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  if not exists (select 1 from public.user_roles ur where ur.user_id = p_user and ur.role in ('TRAINER', 'RECEPTIONIST')) then
    raise exception 'Staff member not found' using errcode = '22023';
  end if;
  -- Only a photo uploaded for this person: members/<their id>/<file>.
  if v_path is not null and (left(v_path, 45) <> 'members/' || p_user::text || '/' or v_path like '%..%' or char_length(v_path) > 200) then
    raise exception 'Photo path is not valid' using errcode = '22023';
  end if;
  update public.profiles set avatar_path = v_path where id = p_user;
  insert into public.audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
  values (v_actor, 'staff_photo_updated', 'profiles', p_user, jsonb_build_object('photo', v_path is not null));
end;
$$;
revoke all on function public.owner_set_staff_photo(uuid, text) from public, anon;
grant execute on function public.owner_set_staff_photo(uuid, text) to authenticated;
