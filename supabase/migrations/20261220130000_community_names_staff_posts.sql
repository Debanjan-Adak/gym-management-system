-- Community: show who wrote each comment, and only the gym team (owner, front desk, trainers) can post.
-- Changes two read functions and create_post in place (same signatures). No table or policy changes.
-- A name is first name plus last initial ("Aarav S."), like the leaderboard; a trainer's post or comment also shows "Trainer".

create or replace function private.person_label(p_user uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(nullif(split_part(btrim(p.full_name), ' ', 1), ''), 'Member')
         || case when position(' ' in btrim(coalesce(p.full_name, ''))) > 0
                 then ' ' || upper(left(split_part(btrim(p.full_name), ' ', 2), 1)) || '.' else '' end
    from public.profiles p where p.id = p_user
  union all select 'Member' limit 1;
$$;
revoke all on function private.person_label(uuid) from public, anon, authenticated;

create or replace function public.list_post_comments(p_post_ids uuid[])
returns table (id uuid, post_id uuid, author_label text, body text, created_at timestamptz, mine boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select c.id, c.post_id,
         case when exists (select 1 from public.user_roles r where r.user_id = c.author_id and r.status = 'ACTIVE' and r.role in ('OWNER', 'RECEPTIONIST'))
              then 'Gym team' else private.person_label(c.author_id) end,
         c.body, c.created_at, c.author_id = (select auth.uid())
    from public.post_comments c
   where c.post_id = any (p_post_ids)
     and private.can_see_post(c.post_id)
   order by c.created_at
   limit 2000;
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
              then 'Gym team' else private.person_label(p.created_by) end,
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

-- Owner, front desk and trainers publish straight away. Members cannot post (they can still like and comment).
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
  v_id uuid;
begin
  if not private.has_any_role(array['OWNER','RECEPTIONIST','TRAINER']::public.app_role[]) then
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
  values (v_actor, p_post_type, p_audience, btrim(p_title), nullif(btrim(coalesce(p_body, '')), ''), 'PUBLISHED', now(), p_expires_at, v_actor, now())
  returning id into v_id;
  insert into public.audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
    values (v_actor, 'post_published', 'gym_posts', v_id, jsonb_build_object('type', p_post_type, 'audience', p_audience));
  return v_id;
end;
$$;
