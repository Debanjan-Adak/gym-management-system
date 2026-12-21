-- Members and trainers may like any published post, including notices and offers from the gym team
-- (the old check allowed only community and lost-and-found posts).
drop policy if exists post_votes_insert_member on public.post_votes;
create policy post_votes_insert_member on public.post_votes
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and private.has_any_role(array['MEMBER'::app_role, 'TRAINER'::app_role])
    and exists (select 1 from public.gym_posts gp where gp.id = post_votes.post_id and gp.status = 'PUBLISHED'::post_status)
  );
