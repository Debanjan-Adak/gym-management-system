-- Let the app hear about check-ins and check-outs instantly (so "You're in the gym" appears the moment
-- someone taps). Realtime still obeys the table's row-level security: a member only receives their own
-- visits; staff receive what they may already read. Nothing else changes.
alter publication supabase_realtime add table public.attendance_sessions;

-- To undo:  alter publication supabase_realtime drop table public.attendance_sessions;
