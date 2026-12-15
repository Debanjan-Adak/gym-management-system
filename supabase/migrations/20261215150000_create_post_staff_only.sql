-- Only the gym team posts. Members and trainers read, like and comment.
CREATE OR REPLACE FUNCTION public.create_post(p_post_type gym_post_type, p_audience post_audience, p_title text, p_body text DEFAULT NULL::text, p_expires_at timestamp with time zone DEFAULT NULL::timestamp with time zone)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_actor uuid := (select auth.uid());
  v_id uuid;
begin
  if not private.has_any_role(array['OWNER','RECEPTIONIST']::public.app_role[]) then
    raise exception 'Only the gym team can post' using errcode = '42501';
  end if;
  if p_title is null or length(btrim(p_title)) < 1 or length(p_title) > 120 then
    raise exception 'Title must be 1 to 120 characters' using errcode = '22023';
  end if;
  if p_body is not null and length(p_body) > 2000 then
    raise exception 'Text must be 2000 characters or fewer' using errcode = '22023';
  end if;
  if p_expires_at is not null and p_expires_at <= now() then
    raise exception 'Expiry must be in the future' using errcode = '22023';
  end if;

  insert into public.gym_posts (created_by, post_type, audience, title, body, status, published_at, expires_at, reviewed_by, reviewed_at)
  values (v_actor, p_post_type, p_audience, btrim(p_title), nullif(btrim(coalesce(p_body, '')), ''), 'PUBLISHED',
          now(), p_expires_at, v_actor, now())
  returning id into v_id;

  insert into public.audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
  values (v_actor, 'post_published', 'gym_posts', v_id, jsonb_build_object('type', p_post_type, 'audience', p_audience));
  return v_id;
end;
$function$;
