-- Personal chats between a trainer and their assigned member (text only).
--
--   open_trainer_chat(p_other)   trainer -> own ACTIVE client, or member -> own ACTIVE trainer. Returns the existing
--                                DIRECT conversation for the pair or creates one with the two participants.
--                                An advisory lock on the pair stops two taps creating two chats.
--   my_chats()                   the caller's chats plus the people they may start one with (conversation_id null):
--                                other person's name, last message, time, unread count (via last_read_at), can_send.
--   mark_chat_read(id)           sets the caller's last_read_at (own read state only, not audited).
--   messages_direct_pair_active  RESTRICTIVE insert policy: in a DIRECT chat you can only send while the
--                                trainer-member link is ACTIVE. Other conversation types are unaffected.
--
-- Messages are read and sent through the Data API under the existing participant policies.
-- Additive only.

create or replace function private.direct_pair_active(p_a uuid, p_b uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.trainer_clients tc
     where tc.status = 'ACTIVE'
       and ((tc.trainer_user_id = p_a and tc.member_user_id = p_b) or (tc.trainer_user_id = p_b and tc.member_user_id = p_a))
       and exists (select 1 from public.user_roles r where r.user_id = tc.trainer_user_id and r.role = 'TRAINER' and r.status = 'ACTIVE')
       and exists (select 1 from public.user_roles r where r.user_id = tc.member_user_id and r.role = 'MEMBER' and r.status = 'ACTIVE')
  );
$$;

create or replace function private.can_send_in_conversation(p_conversation_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when (select c.conversation_type from public.conversations c where c.id = p_conversation_id) is distinct from 'DIRECT' then true
    else private.direct_pair_active(
      (select auth.uid()),
      (select cp.user_id from public.conversation_participants cp
        where cp.conversation_id = p_conversation_id and cp.user_id <> (select auth.uid()) limit 1))
  end;
$$;

revoke all on function private.direct_pair_active(uuid, uuid) from public, anon;
revoke all on function private.can_send_in_conversation(uuid) from public, anon;
grant execute on function private.can_send_in_conversation(uuid) to authenticated;

create policy messages_direct_pair_active on public.messages
  as restrictive
  for insert to authenticated
  with check (private.can_send_in_conversation(conversation_id));

create or replace function public.open_trainer_chat(p_other uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_id uuid;
begin
  if v_actor is null or p_other is null or p_other = v_actor then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  if not private.direct_pair_active(v_actor, p_other) then
    raise exception 'You can only chat with your own trainer or client' using errcode = '42501';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('direct-chat:' || least(v_actor, p_other)::text || ':' || greatest(v_actor, p_other)::text, 0));

  select c.id into v_id
    from public.conversations c
   where c.conversation_type = 'DIRECT'
     and exists (select 1 from public.conversation_participants a where a.conversation_id = c.id and a.user_id = v_actor)
     and exists (select 1 from public.conversation_participants b where b.conversation_id = c.id and b.user_id = p_other)
     and (select count(*) from public.conversation_participants x where x.conversation_id = c.id) = 2
   order by c.created_at
   limit 1;

  if v_id is not null then
    update public.conversation_participants set left_at = null
     where conversation_id = v_id and user_id in (v_actor, p_other) and left_at is not null;
    return v_id;
  end if;

  insert into public.conversations (conversation_type, created_by) values ('DIRECT', v_actor) returning id into v_id;
  insert into public.conversation_participants (conversation_id, user_id) values (v_id, v_actor), (v_id, p_other);

  insert into public.audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
  values (v_actor, 'chat_opened', 'conversations', v_id, jsonb_build_object('other_user_id', p_other));
  return v_id;
end;
$$;

create or replace function public.my_chats()
returns table (
  conversation_id uuid, other_user_id uuid, other_name text, last_body text, last_at timestamptz,
  unread_count integer, can_send boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  with me as (select (select auth.uid()) as uid),
  chats as (
    select c.id as conversation_id, o.user_id as other_user_id, mine.last_read_at
      from public.conversations c
      join public.conversation_participants mine on mine.conversation_id = c.id and mine.user_id = (select uid from me) and mine.left_at is null
      join public.conversation_participants o on o.conversation_id = c.id and o.user_id <> (select uid from me)
     where c.conversation_type = 'DIRECT'
  ),
  pairs as (
    select case when tc.trainer_user_id = (select uid from me) then tc.member_user_id else tc.trainer_user_id end as other_user_id
      from public.trainer_clients tc
     where tc.status = 'ACTIVE' and (select uid from me) in (tc.trainer_user_id, tc.member_user_id)
  )
  select ch.conversation_id, ch.other_user_id,
         coalesce(nullif(btrim(p.full_name), ''), 'Gym user'),
         lm.body, lm.created_at,
         (select count(*)::integer from public.messages m
           where m.conversation_id = ch.conversation_id and m.sender_user_id <> (select uid from me)
             and m.deleted_at is null and m.created_at > coalesce(ch.last_read_at, '-infinity'::timestamptz)),
         private.direct_pair_active((select uid from me), ch.other_user_id)
    from chats ch
    left join public.profiles p on p.id = ch.other_user_id
    left join lateral (
      select m.body, m.created_at from public.messages m
       where m.conversation_id = ch.conversation_id and m.deleted_at is null
       order by m.created_at desc limit 1
    ) lm on true
  union all
  select null, pr.other_user_id, coalesce(nullif(btrim(p.full_name), ''), 'Gym user'), null, null, 0,
         private.direct_pair_active((select uid from me), pr.other_user_id)
    from pairs pr
    left join public.profiles p on p.id = pr.other_user_id
   where not exists (select 1 from chats ch where ch.other_user_id = pr.other_user_id)
     and private.direct_pair_active((select uid from me), pr.other_user_id)
   order by 5 desc nulls last, 3;
$$;

create or replace function public.mark_chat_read(p_conversation_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.conversation_participants
     set last_read_at = now()
   where conversation_id = p_conversation_id and user_id = (select auth.uid()) and left_at is null;
$$;

revoke all on function public.open_trainer_chat(uuid) from public, anon;
revoke all on function public.my_chats() from public, anon;
revoke all on function public.mark_chat_read(uuid) from public, anon;
grant execute on function public.open_trainer_chat(uuid) to authenticated;
grant execute on function public.my_chats() to authenticated;
grant execute on function public.mark_chat_read(uuid) to authenticated;

-- Rollback: drop policy messages_direct_pair_active on public.messages; drop the functions above.
