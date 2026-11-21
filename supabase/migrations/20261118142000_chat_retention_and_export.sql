-- Weekly chat clean-up and the owner's chat record download.
--
--   run_chat_retention()          cron/service only. Deletes messages older than the start of the previous IST week
--                                 (weeks start Monday 00:00 IST), writes the count to audit_logs, and tells every active
--                                 owner that last week's messages go next week, with a link to the download page.
--   chat-weekly-purge             cron '30 21 * * 0' = Monday 03:00 IST.
--   owner_export_chat_logs(from, to)  OWNER only, IST dates inclusive, at most 62 days, audited.
--
-- Chat attachments (chat-attachments bucket) are not deleted: pg_net is off, so no storage clean-up job. The chat UI
-- is text only, so none are created yet.
-- Additive only.

create or replace function public.run_chat_retention()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_week_start timestamp := date_trunc('week', now() at time zone 'Asia/Kolkata');   -- this Monday 00:00 IST
  v_cutoff timestamptz := (v_week_start - interval '7 days') at time zone 'Asia/Kolkata';
  v_count integer;
  v_last_from date := (v_week_start - interval '7 days')::date;
  v_last_to date := (v_week_start - interval '1 day')::date;
  v_delete_on date := (v_week_start + interval '7 days')::date;
begin
  delete from public.messages where created_at < v_cutoff;
  get diagnostics v_count = row_count;

  insert into public.audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
  values (null, 'chat_retention', 'messages', null, jsonb_build_object('deleted', v_count, 'before', v_cutoff));

  if exists (select 1 from public.messages where created_at >= v_cutoff
               and created_at < v_week_start at time zone 'Asia/Kolkata') then
    insert into public.notifications (user_id, notification_type, title, body, data)
    select distinct r.user_id, 'chat_retention', 'Download chat records',
           'Chat messages from ' || to_char(v_last_from, 'FMDD Mon') || ' to ' || to_char(v_last_to, 'FMDD Mon')
             || ' will be deleted on ' || to_char(v_delete_on, 'FMDD Mon') || '. Download them before then.',
           jsonb_build_object('link', '/owner/chat-logs', 'from', v_last_from, 'to', v_last_to)
      from public.user_roles r
     where r.role = 'OWNER' and r.status = 'ACTIVE';
  end if;
  return v_count;
end;
$$;

revoke all on function public.run_chat_retention() from public, anon, authenticated;
grant execute on function public.run_chat_retention() to service_role;

select cron.schedule('chat-weekly-purge', '30 21 * * 0', 'select public.run_chat_retention()');

create or replace function public.owner_export_chat_logs(p_from date, p_to date)
returns table (
  sent_at timestamptz, conversation_id uuid, sender_name text, sender_role text, recipient_name text,
  message_type public.message_type, body text
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_rows integer;
begin
  if not private.has_any_role(array['OWNER']::public.app_role[]) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 62 then
    raise exception 'Pick a date range of up to 2 months' using errcode = '22023';
  end if;

  return query
    select m.created_at, m.conversation_id,
           coalesce(nullif(btrim(sp.full_name), ''), 'Gym user'),
           case when exists (select 1 from public.user_roles r where r.user_id = m.sender_user_id and r.role = 'TRAINER') then 'Trainer'
                when exists (select 1 from public.user_roles r where r.user_id = m.sender_user_id and r.role = 'MEMBER') then 'Member'
                else 'Staff' end,
           (select string_agg(coalesce(nullif(btrim(op.full_name), ''), 'Gym user'), ', ')
              from public.conversation_participants cp left join public.profiles op on op.id = cp.user_id
             where cp.conversation_id = m.conversation_id and cp.user_id <> m.sender_user_id),
           m.message_type,
           case when m.deleted_at is not null then '(deleted)' else m.body end
      from public.messages m
      left join public.profiles sp on sp.id = m.sender_user_id
     where m.created_at >= p_from::timestamp at time zone 'Asia/Kolkata'
       and m.created_at < (p_to + 1)::timestamp at time zone 'Asia/Kolkata'
     order by m.conversation_id, m.created_at;

  get diagnostics v_rows = row_count;
  insert into public.audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
  values (v_actor, 'chat_logs_exported', 'messages', null, jsonb_build_object('from', p_from, 'to', p_to, 'rows', v_rows));
end;
$$;

revoke all on function public.owner_export_chat_logs(date, date) from public, anon;
grant execute on function public.owner_export_chat_logs(date, date) to authenticated;

-- Rollback: select cron.unschedule('chat-weekly-purge'); drop function public.run_chat_retention();
-- drop function public.owner_export_chat_logs(date, date);
