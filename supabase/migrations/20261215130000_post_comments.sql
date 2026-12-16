-- Comments on community posts.
-- The table has no direct access: everything goes through the functions below, which apply the same "who may see this post"
-- rule as list_posts. As in the feed, commenters are shown as "Gym team" or "Member" (never a name), and "mine" marks your own.

create table if not exists public.post_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.gym_posts (id) on delete cascade,
  author_id uuid not null references auth.users (id),
  body text not null check (length(btrim(body)) between 1 and 500),
  created_at timestamptz not null default now()
);
create index if not exists post_comments_post_idx on public.post_comments (post_id, created_at);
alter table public.post_comments enable row level security;
revoke all on table public.post_comments from anon, authenticated;

-- The same visibility rule as list_posts, for one post.
create or replace function private.can_see_post(p_post_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.has_any_role(array['OWNER','RECEPTIONIST','TRAINER','MEMBER']::public.app_role[])
     and exists (
       select 1 from public.gym_posts p
        where p.id = p_post_id and p.status = 'PUBLISHED'
          and (p.expires_at is null or p.expires_at > now())
          and (p.audience in ('PUBLIC', 'ALL')
               or (p.audience = 'MEMBERS' and private.has_any_role(array['MEMBER']::public.app_role[]))
               or (p.audience = 'TRAINERS' and private.has_any_role(array['TRAINER']::public.app_role[]))
               or private.has_any_role(array['OWNER','RECEPTIONIST']::public.app_role[])));
$$;
revoke all on function private.can_see_post(uuid) from public, anon;

-- Comments for several posts at once (the feed shows them beside each post).
create or replace function public.list_post_comments(p_post_ids uuid[])
returns table (id uuid, post_id uuid, author_label text, body text, created_at timestamptz, mine boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select c.id, c.post_id,
         case when exists (select 1 from public.user_roles r where r.user_id = c.author_id and r.status = 'ACTIVE' and r.role in ('OWNER', 'RECEPTIONIST'))
              then 'Gym team' else 'Member' end,
         c.body, c.created_at, c.author_id = (select auth.uid())
    from public.post_comments c
   where c.post_id = any (p_post_ids)
     and private.can_see_post(c.post_id)
   order by c.created_at
   limit 2000;
$$;

create or replace function public.add_post_comment(p_post_id uuid, p_body text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if (select auth.uid()) is null or not private.can_see_post(p_post_id) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  if p_body is null or length(btrim(p_body)) = 0 or length(btrim(p_body)) > 500 then
    raise exception 'Write between 1 and 500 characters' using errcode = '22023';
  end if;
  insert into public.post_comments (post_id, author_id, body) values (p_post_id, (select auth.uid()), btrim(p_body))
  returning id into v_id;
  return v_id;
end;
$$;

-- You can remove your own comment; the owner and front desk can remove anyone's.
create or replace function public.delete_post_comment(p_comment_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.post_comments c
   where c.id = p_comment_id
     and (c.author_id = (select auth.uid()) or private.has_any_role(array['OWNER','RECEPTIONIST']::public.app_role[]));
  if not found then
    raise exception 'Not found or not allowed' using errcode = 'P0002';
  end if;
end;
$$;

revoke all on function public.list_post_comments(uuid[]) from public, anon;
revoke all on function public.add_post_comment(uuid, text) from public, anon;
revoke all on function public.delete_post_comment(uuid) from public, anon;
grant execute on function public.list_post_comments(uuid[]) to authenticated;
grant execute on function public.add_post_comment(uuid, text) to authenticated;
grant execute on function public.delete_post_comment(uuid) to authenticated;
