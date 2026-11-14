-- Community posts: create, review, delete, and a feed that labels authors without exposing names.
--
-- Why functions: gym_posts has no INSERT or UPDATE policy for anyone, so posts cannot be created or
-- moderated directly. Voting on posts and complaints already works under existing policies and is unchanged.
--
--   create_post        staff publish straight away (any type, any audience, optional expiry).
--                      Members and trainers can post COMMUNITY or LOST_FOUND; those wait for review (max 5 waiting).
--   moderate_post      staff: approve / reject a waiting post, or archive a published one. The author is notified.
--   delete_post        owner only: permanently delete a post and its votes.
--   list_posts         the feed the caller may see, with an "author_label" (Gym team / Member) and whether the
--                      caller voted. Author names are never returned.
--   my_posts           the caller's own posts with their review status (the table policy hides waiting posts).
--
-- Additive only: no existing table, policy or trigger is changed.

create or replace function public.create_post(
  p_post_type public.gym_post_type,
  p_audience public.post_audience,
  p_title text,
  p_body text default null,
  p_expires_at timestamptz default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_staff boolean := private.has_any_role(array['OWNER','RECEPTIONIST']::public.app_role[]);
  v_id uuid;
  v_status public.post_status;
  v_audience public.post_audience;
begin
  if not v_staff and not private.has_any_role(array['MEMBER','TRAINER']::public.app_role[]) then
    raise exception 'Not authorized' using errcode = '42501';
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

  if v_staff then
    v_status := 'PUBLISHED';
    v_audience := p_audience;
  else
    if p_post_type not in ('COMMUNITY', 'LOST_FOUND') then
      raise exception 'You can post to the community or lost and found' using errcode = '22023';
    end if;
    if (select count(*) from public.gym_posts where created_by = v_actor and status = 'PENDING_REVIEW') >= 5 then
      raise exception 'You already have 5 posts waiting for review' using errcode = '22023';
    end if;
    v_status := 'PENDING_REVIEW';
    v_audience := 'ALL';
    p_expires_at := null;
  end if;

  insert into public.gym_posts (created_by, post_type, audience, title, body, status, published_at, expires_at, reviewed_by, reviewed_at)
  values (v_actor, p_post_type, v_audience, btrim(p_title), nullif(btrim(coalesce(p_body, '')), ''), v_status,
          case when v_staff then now() end, p_expires_at,
          case when v_staff then v_actor end, case when v_staff then now() end)
  returning id into v_id;

  if v_staff then
    insert into public.audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
    values (v_actor, 'post_published', 'gym_posts', v_id, jsonb_build_object('type', p_post_type, 'audience', v_audience));
  end if;
  return v_id;
end;
$$;

create or replace function public.moderate_post(p_post_id uuid, p_action text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_post public.gym_posts%rowtype;
  v_new public.post_status;
begin
  if not private.has_any_role(array['OWNER','RECEPTIONIST']::public.app_role[]) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  if p_action not in ('approve', 'reject', 'archive') then
    raise exception 'Action must be approve, reject or archive' using errcode = '22023';
  end if;

  select * into v_post from public.gym_posts where id = p_post_id for update;
  if not found then
    raise exception 'Post not found' using errcode = 'P0002';
  end if;

  if p_action in ('approve', 'reject') then
    if v_post.status <> 'PENDING_REVIEW' then
      raise exception 'Only a post waiting for review can be approved or rejected' using errcode = '22023';
    end if;
    if p_action = 'approve' and v_post.expires_at is not null and v_post.expires_at <= now() then
      raise exception 'This post has already expired' using errcode = '22023';
    end if;
    v_new := case when p_action = 'approve' then 'PUBLISHED'::public.post_status else 'REJECTED'::public.post_status end;
  else
    if v_post.status <> 'PUBLISHED' then
      raise exception 'Only a published post can be archived' using errcode = '22023';
    end if;
    v_new := 'ARCHIVED';
  end if;

  update public.gym_posts
     set status = v_new,
         published_at = case when v_new = 'PUBLISHED' then now() else published_at end,
         reviewed_by = v_actor,
         reviewed_at = now()
   where id = p_post_id;

  insert into public.audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
  values (v_actor, 'post_' || p_action, 'gym_posts', p_post_id, jsonb_build_object('title', v_post.title));

  if p_action in ('approve', 'reject') and v_post.created_by <> v_actor then
    insert into public.notifications (user_id, notification_type, title, body, data)
    values (v_post.created_by, 'post_review',
            case when p_action = 'approve' then 'Your post is now live' else 'Your post was not accepted' end,
            null, jsonb_build_object('post_id', p_post_id));
  end if;
end;
$$;

create or replace function public.delete_post(p_post_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_post public.gym_posts%rowtype;
begin
  if not private.has_any_role(array['OWNER']::public.app_role[]) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  select * into v_post from public.gym_posts where id = p_post_id for update;
  if not found then
    raise exception 'Post not found' using errcode = 'P0002';
  end if;

  delete from public.post_votes where post_id = p_post_id;
  delete from public.gym_posts where id = p_post_id;

  insert into public.audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
  values (v_actor, 'post_deleted', 'gym_posts', p_post_id,
          jsonb_build_object('title', v_post.title, 'type', v_post.post_type, 'status', v_post.status, 'created_by', v_post.created_by));
end;
$$;

create or replace function public.list_posts(p_limit integer default 50)
returns table (
  id uuid, post_type public.gym_post_type, audience public.post_audience, title text, body text,
  author_label text, published_at timestamptz, expires_at timestamptz, vote_count integer, i_voted boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, p.post_type, p.audience, p.title, p.body,
         case when exists (select 1 from public.user_roles r where r.user_id = p.created_by and r.status = 'ACTIVE' and r.role in ('OWNER', 'RECEPTIONIST'))
              then 'Gym team' else 'Member' end,
         p.published_at, p.expires_at, p.vote_count,
         exists (select 1 from public.post_votes v where v.post_id = p.id and v.user_id = (select auth.uid()))
    from public.gym_posts p
   where private.has_any_role(array['OWNER','RECEPTIONIST','TRAINER','MEMBER']::public.app_role[])
     and p.status = 'PUBLISHED'
     and (p.expires_at is null or p.expires_at > now())
     and (p.audience in ('PUBLIC', 'ALL')
          or (p.audience = 'MEMBERS' and private.has_any_role(array['MEMBER']::public.app_role[]))
          or (p.audience = 'TRAINERS' and private.has_any_role(array['TRAINER']::public.app_role[]))
          or private.has_any_role(array['OWNER','RECEPTIONIST']::public.app_role[]))
   order by p.published_at desc nulls last
   limit least(greatest(coalesce(p_limit, 50), 1), 100);
$$;

create or replace function public.my_posts()
returns table (id uuid, post_type public.gym_post_type, title text, status public.post_status, created_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, p.post_type, p.title, p.status, p.created_at
    from public.gym_posts p
   where p.created_by = (select auth.uid())
   order by p.created_at desc
   limit 30;
$$;

revoke all on function public.create_post(public.gym_post_type, public.post_audience, text, text, timestamptz) from public, anon;
revoke all on function public.moderate_post(uuid, text) from public, anon;
revoke all on function public.delete_post(uuid) from public, anon;
revoke all on function public.list_posts(integer) from public, anon;
revoke all on function public.my_posts() from public, anon;
grant execute on function public.create_post(public.gym_post_type, public.post_audience, text, text, timestamptz) to authenticated;
grant execute on function public.moderate_post(uuid, text) to authenticated;
grant execute on function public.delete_post(uuid) to authenticated;
grant execute on function public.list_posts(integer) to authenticated;
grant execute on function public.my_posts() to authenticated;

-- Rollback (if ever needed): drop each function above with its argument list.
