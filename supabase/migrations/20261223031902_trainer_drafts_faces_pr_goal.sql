-- 1. A workout draft with nobody picked yet. Once sent it must have its client, as today.
alter table public.workout_sessions alter column trainer_client_id drop not null;
alter table public.workout_sessions alter column member_user_id drop not null;
alter table public.workout_sessions add constraint workout_session_client_when_sent check (
  (trainer_client_id is null) = (member_user_id is null)
  and (status = 'DRAFT' or member_user_id is not null)
);
create policy workout_sessions_trainer_insert_unassigned on public.workout_sessions for insert to authenticated
  with check (
    trainer_user_id = (select auth.uid()) and status = 'DRAFT'
    and member_user_id is null and trainer_client_id is null
    and private.has_any_role(array['TRAINER']::public.app_role[])
  );
-- Sending copies the draft to each client, then the draft itself goes. Only a trainer's own drafts with no client can be deleted.
grant delete on public.workout_sessions to authenticated;
create policy workout_sessions_trainer_delete_unassigned on public.workout_sessions for delete to authenticated
  using (trainer_user_id = (select auth.uid()) and status = 'DRAFT' and member_user_id is null);

-- 2. The photo (its key only) and gender of a trainer's own active clients. Nobody else's.
create function public.trainer_client_faces()
returns table (member_user_id uuid, avatar_path text, gender text)
language sql stable security definer set search_path to ''
as $$
  select tc.member_user_id, p.avatar_path, p.gender
  from public.trainer_clients tc join public.profiles p on p.id = tc.member_user_id
  where tc.trainer_user_id = (select auth.uid()) and tc.status = 'ACTIVE'
    and private.has_any_role(array['TRAINER']::public.app_role[])
$$;
revoke all on function public.trainer_client_faces() from public, anon;
grant execute on function public.trainer_client_faces() to authenticated;

-- 3. A member's goal for an exercise, kept on the record it was set from and in that record's own measure:
-- kg (reps when the record has no weight), seconds or metres.
alter table public.exercise_prs add column goal numeric check (goal is null or goal > 0);
