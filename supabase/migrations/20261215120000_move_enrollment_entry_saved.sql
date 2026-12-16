-- Reorder within the same group: people still waiting (QUEUED) among themselves, and people already saved at the reader
-- and waiting for their account (ENROLLED) among themselves. Someone at the reader (CLAIMED) cannot be moved.
-- The list is ordered by queued_at, so a move only changes that one timestamp: no other row is touched.
-- Position 1 is the top; a position past the end puts the person at the bottom; anything between is the middle.
-- Only people still waiting (QUEUED) can be moved; one at the reader or already saved cannot.

create or replace function public.move_enrollment_entry(p_entry_id uuid, p_position integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ids uuid[];
  v_times timestamptz[];
  v_n integer;
  v_pos integer;
  v_new timestamptz;
  v_status text;
begin
  if not private.has_any_role(array['OWNER','RECEPTIONIST']::public.app_role[]) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  if p_position is null or p_position < 1 then
    raise exception 'Position must be 1 or more' using errcode = '22023';
  end if;
  perform private.lock_fingerprint_ids();

  select status into v_status from public.fingerprint_enrollment_queue where id = p_entry_id and status in ('QUEUED', 'ENROLLED');
  if v_status is null then
    raise exception 'Only someone waiting or saved can be moved' using errcode = 'P0002';
  end if;

  -- Everyone else who is waiting, in order.
  select coalesce(array_agg(q.id order by q.queued_at, q.id), '{}'), coalesce(array_agg(q.queued_at order by q.queued_at, q.id), '{}')
    into v_ids, v_times
    from public.fingerprint_enrollment_queue q
   where q.status = v_status and q.id <> p_entry_id;
  v_n := coalesce(array_length(v_ids, 1), 0);
  if v_n = 0 then return; end if;

  v_pos := least(p_position, v_n + 1);
  if v_pos = 1 then
    v_new := v_times[1] - interval '1 second';
  elsif v_pos = v_n + 1 then
    v_new := greatest(clock_timestamp(), v_times[v_n] + interval '1 millisecond');
  else
    v_new := v_times[v_pos - 1] + (v_times[v_pos] - v_times[v_pos - 1]) / 2;
  end if;

  update public.fingerprint_enrollment_queue set queued_at = v_new where id = p_entry_id and status = v_status;
  insert into public.audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
  values ((select auth.uid()), 'fingerprint_enrollment_moved', 'fingerprint_enrollment_queue', p_entry_id, jsonb_build_object('position', v_pos));
end;
$$;

revoke all on function public.move_enrollment_entry(uuid, integer) from public, anon;
grant execute on function public.move_enrollment_entry(uuid, integer) to authenticated;
