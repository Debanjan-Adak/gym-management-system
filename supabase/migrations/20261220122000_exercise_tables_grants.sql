-- The tables had RLS policies but no table privileges, so every request from a signed-in member returned 403.
-- Row rules still limit what each member sees and changes.
grant select, insert, update, delete on public.exercises to authenticated;
grant select, insert, update, delete on public.exercise_prs to authenticated;
