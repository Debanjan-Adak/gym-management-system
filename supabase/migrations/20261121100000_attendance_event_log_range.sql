-- Fingerprint log for a date range (OWNER or RECEPTIONIST). Additive: attendance_event_log(integer) is unchanged.
create or replace function public.attendance_event_log_range(p_from timestamptz, p_to timestamptz, p_limit integer default 500, p_offset integer default 0)
returns table (
  id uuid, received_at timestamptz, device_timestamp timestamptz, device_name text, event_type public.attendance_event_type,
  device_member_identifier text, member_name text, member_email text,
  processing_status public.attendance_processing_status, rejection_reason text
)
language sql
stable
security definer
set search_path = ''
as $$
  select e.id, e.received_at, e.device_timestamp, d.device_name, e.event_type, e.device_member_identifier,
         p.full_name, p.email, e.processing_status, e.rejection_reason
    from public.attendance_events e
    join public.devices d on d.id = e.device_id
    left join public.profiles p on p.id = e.member_user_id
   where private.has_any_role(array['OWNER','RECEPTIONIST']::public.app_role[])
     and e.device_timestamp >= p_from and e.device_timestamp < p_to
   order by e.device_timestamp desc, e.id
   limit least(greatest(coalesce(p_limit, 500), 1), 1000)
   offset greatest(coalesce(p_offset, 0), 0);
$$;
revoke all on function public.attendance_event_log_range(timestamptz, timestamptz, integer, integer) from public, anon;
grant execute on function public.attendance_event_log_range(timestamptz, timestamptz, integer, integer) to authenticated;
-- Rollback: drop function public.attendance_event_log_range(timestamptz, timestamptz, integer, integer);
