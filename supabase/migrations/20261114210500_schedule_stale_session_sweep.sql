-- Runs the 12-hour auto-exit sweep every 5 minutes (members only; trainers are exempt).
-- Also swept on every device tap and heartbeat, so the count stays right if this job is ever disabled.
create extension if not exists pg_cron;
select cron.schedule('close-stale-sessions', '*/5 * * * *', $$select public.close_stale_sessions()$$);

-- To stop it:  select cron.unschedule('close-stale-sessions');
