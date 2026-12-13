-- Images move to Cloudflare R2 (public bucket, random names). Paths saved in the database become R2 keys:
--   posts/<post id>/<uuid>.<ext>       gym_posts.media_path
--   members/<member id>/<uuid>.<ext>   profiles.avatar_path
-- The checks keep their meaning (a path must belong to that post / that member); only the prefix changes, and
-- set_post_media no longer looks the file up in Supabase Storage (R2 is not visible from SQL).
-- Post photos older than a year are deleted by an R2 lifecycle rule; a daily job clears their paths here.
-- In-place edits of the live bodies (anchors checked; re-running is a no-op).

do $do$
declare d text;
begin
  d := pg_get_functiondef('public.set_post_media(uuid,text)'::regprocedure);
  if position($a$'posts/' || p_post_id::text$a$ in d) = 0 then
    if position($a$p_path not like p_post_id::text || '/%'$a$ in d) = 0 then raise exception 'set_post_media anchor not found'; end if;
    d := replace(d, $a$p_path not like p_post_id::text || '/%'$a$, $b$p_path not like 'posts/' || p_post_id::text || '/%'$b$);
    d := regexp_replace(d, $a$\s*if not exists \(select 1 from storage\.objects o where o\.bucket_id = 'post-media' and o\.name = p_path\) then\s*raise exception 'Image not found' using errcode = 'P0002';\s*end if;$a$, '');
    execute d;
  end if;

  d := pg_get_functiondef('public.set_my_details(date,text)'::regprocedure);
  if position($a$left(v_path, 37) <> v_actor::text || '/'$a$ in d) > 0 then
    d := replace(d, $a$left(v_path, 37) <> v_actor::text || '/'$a$, $b$left(v_path, 45) <> 'members/' || v_actor::text || '/'$b$);
    execute d;
  end if;

  d := pg_get_functiondef('public.staff_set_member_details(uuid,text,date,text,text)'::regprocedure);
  if position($a$left(v_path, 37) <> p_member::text || '/'$a$ in d) > 0 then
    d := replace(d, $a$left(v_path, 37) <> p_member::text || '/'$a$, $b$left(v_path, 45) <> 'members/' || p_member::text || '/'$b$);
    execute d;
  end if;
end
$do$;

-- Post photos are deleted from R2 after 365 days; stop linking them from the same day.
create extension if not exists pg_cron;
select cron.schedule(
  'expire-post-photos',
  '30 2 * * *',
  $$update public.gym_posts set media_path = null
     where media_path like 'posts/%' and created_at < now() - interval '365 days'$$
);
