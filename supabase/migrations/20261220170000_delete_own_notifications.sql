-- A person may delete their own notifications (swipe a notification away).
create policy notifications_delete_own on public.notifications
  for delete to authenticated
  using (user_id = (select auth.uid()));
grant delete on public.notifications to authenticated;
