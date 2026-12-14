-- The owner could not save "Closed every week": authenticated has column-level UPDATE on gym_public_profile, and
-- closed_weekdays (added in 20261212120000) was never added to that list, so every save failed with a privilege error.
-- Who may write is still decided by the RLS policy gym_public_profile_owner_update (OWNER only).
grant update (closed_weekdays) on public.gym_public_profile to authenticated;
