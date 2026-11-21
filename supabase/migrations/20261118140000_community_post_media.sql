-- Community posts: images and disappearing posts.
--
--   post-media bucket   private, jpeg/png/webp up to 2 MB. Path is "<post id>/<file>".
--                       Owner and receptionist upload. Anyone signed in can read a file only while a post they can see
--                       (gym_posts RLS) points at it, so an archived or expired post's image stops being readable.
--   set_post_media      owner/receptionist attach an uploaded file to a post.
--   archive-expired-posts  hourly cron: PUBLISHED posts past expires_at become ARCHIVED.
--
-- Files are not deleted when a post is archived or deleted (pg_net is off, so no storage clean-up job). They stay
-- private and unreadable to members once no visible post points at them.
--
-- Additive only.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('post-media', 'post-media', false, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy post_media_insert_staff on storage.objects
  for insert to authenticated
  with check (bucket_id = 'post-media' and private.has_any_role(array['OWNER','RECEPTIONIST']::public.app_role[]));

-- The subquery runs under the caller's gym_posts RLS, so only posts the caller may see count.
create policy post_media_read_visible on storage.objects
  for select to authenticated
  using (bucket_id = 'post-media' and exists (select 1 from public.gym_posts p where p.media_path = objects.name));

create or replace function public.set_post_media(p_post_id uuid, p_path text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
begin
  if not private.has_any_role(array['OWNER','RECEPTIONIST']::public.app_role[]) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  if p_path is null or p_path not like p_post_id::text || '/%' or p_path like '%..%' then
    raise exception 'The image path must start with the post id' using errcode = '22023';
  end if;
  if not exists (select 1 from storage.objects o where o.bucket_id = 'post-media' and o.name = p_path) then
    raise exception 'Image not found' using errcode = 'P0002';
  end if;

  update public.gym_posts set media_path = p_path where id = p_post_id;
  if not found then
    raise exception 'Post not found' using errcode = 'P0002';
  end if;

  insert into public.audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
  values (v_actor, 'post_media_set', 'gym_posts', p_post_id, jsonb_build_object('path', p_path));
end;
$$;

revoke all on function public.set_post_media(uuid, text) from public, anon;
grant execute on function public.set_post_media(uuid, text) to authenticated;

-- Cron only (runs as postgres); not callable from the API.
create or replace function private.archive_expired_posts()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  update public.gym_posts
     set status = 'ARCHIVED'
   where status = 'PUBLISHED' and expires_at is not null and expires_at <= now();
  get diagnostics v_count = row_count;
  if v_count > 0 then
    insert into public.audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
    values (null, 'posts_auto_archived', 'gym_posts', null, jsonb_build_object('count', v_count));
  end if;
  return v_count;
end;
$$;

revoke all on function private.archive_expired_posts() from public, anon, authenticated;

select cron.schedule('archive-expired-posts', '0 * * * *', 'select private.archive_expired_posts()');

-- Rollback: select cron.unschedule('archive-expired-posts'); drop function private.archive_expired_posts();
-- drop function public.set_post_media(uuid, text); drop policy post_media_read_visible on storage.objects;
-- drop policy post_media_insert_staff on storage.objects; (bucket left in place if it holds files)
