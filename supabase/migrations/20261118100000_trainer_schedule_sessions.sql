-- Trainer schedules many sessions in one go: one client, one time, many days.
-- Additive: one RPC, and the existing private.notify_appointment trigger function re-created with the same body plus
-- one first-line skip, so a bulk booking sends a single summary notification instead of one per session.
-- Times are Indian time (Asia/Kolkata).

create or replace function private.notify_appointment()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_when text := to_char(new.starts_at at time zone 'Asia/Kolkata', 'Dy DD Mon, HH12:MI AM');
begin
  if tg_op = 'INSERT' and current_setting('app.bulk_schedule', true) = 'on' then
    return new;
  end if;
  if tg_op = 'INSERT' then
    if new.status = 'SCHEDULED' then
      insert into public.notifications (user_id, notification_type, title, body, data)
      values (new.member_user_id, 'appointment', 'Training session booked', 'Your session is on ' || v_when || '.', jsonb_build_object('appointment_id', new.id));
    end if;
  elsif new.status = 'CANCELLED' and old.status is distinct from 'CANCELLED' then
    insert into public.notifications (user_id, notification_type, title, body, data)
    values (new.member_user_id, 'appointment', 'Training session cancelled', 'Your session on ' || v_when || ' was cancelled.', jsonb_build_object('appointment_id', new.id));
  elsif new.status = 'SCHEDULED' and (new.starts_at is distinct from old.starts_at) then
    insert into public.notifications (user_id, notification_type, title, body, data)
    values (new.member_user_id, 'appointment', 'Training session moved', 'Your session is now on ' || v_when || '.', jsonb_build_object('appointment_id', new.id));
  end if;
  return new;
end;
$$;

-- Result per day: BOOKED, PAST, TOO_FAR (more than 60 days ahead), ENDED (after the client link ends),
-- CLOSED (gym_closures), CLASH (overlaps a SCHEDULED session of this trainer or this member).
create or replace function public.trainer_schedule_sessions(p_link_id uuid, p_days date[], p_start time, p_minutes int)
returns table (day date, result text)
language plpgsql security definer set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_link public.trainer_clients%rowtype;
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
  v_day date;
  v_from timestamptz;
  v_to timestamptz;
  v_res text;
  v_booked date[] := '{}';
begin
  if not private.has_any_role(array['TRAINER']::public.app_role[]) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  select * into v_link from public.trainer_clients tc
  where tc.id = p_link_id and tc.trainer_user_id = v_actor and tc.status = 'ACTIVE'
    and (tc.ended_on is null or tc.ended_on >= v_today);
  if not found then
    raise exception 'This is not your client' using errcode = '42501';
  end if;
  if p_start is null or p_minutes is null or p_minutes < 15 or p_minutes > 240 then
    raise exception 'Choose a time and a length' using errcode = '22023';
  end if;
  if p_days is null or cardinality(p_days) = 0 or cardinality(p_days) > 62 then
    raise exception 'Choose between 1 and 62 days' using errcode = '22023';
  end if;

  perform set_config('app.bulk_schedule', 'on', true);
  for v_day in select distinct d from unnest(p_days) as u(d) where d is not null order by d loop
    v_from := (v_day + p_start) at time zone 'Asia/Kolkata';
    v_to := v_from + make_interval(mins => p_minutes);
    if v_from <= now() then
      v_res := 'PAST';
    elsif v_day > v_today + 60 then
      v_res := 'TOO_FAR';
    elsif v_link.ended_on is not null and v_day > v_link.ended_on then
      v_res := 'ENDED';
    elsif exists (select 1 from public.gym_closures g where g.closed_on = v_day) then
      v_res := 'CLOSED';
    elsif exists (
      select 1 from public.training_appointments a
      where a.status = 'SCHEDULED'
        and (a.trainer_user_id = v_actor or a.member_user_id = v_link.member_user_id)
        and a.starts_at < v_to and a.ends_at > v_from
    ) then
      v_res := 'CLASH';
    else
      insert into public.training_appointments (trainer_client_id, trainer_user_id, member_user_id, starts_at, ends_at, created_by)
      values (v_link.id, v_actor, v_link.member_user_id, v_from, v_to, v_actor);
      v_booked := v_booked || v_day;
      v_res := 'BOOKED';
    end if;
    day := v_day;
    result := v_res;
    return next;
  end loop;
  perform set_config('app.bulk_schedule', '', true);

  if cardinality(v_booked) > 0 then
    insert into public.notifications (user_id, notification_type, title, body, data)
    values (
      v_link.member_user_id, 'appointment',
      case when cardinality(v_booked) = 1 then 'Training session booked' else cardinality(v_booked) || ' training sessions booked' end,
      'At ' || to_char(p_start, 'HH12:MI AM') || ' on ' ||
        (select string_agg(to_char(b, 'Dy DD Mon'), ', ' order by b) from unnest(v_booked) as x(b)) || '.',
      jsonb_build_object('trainer_client_id', v_link.id, 'days', to_jsonb(v_booked))
    );
    insert into public.audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
    values (v_actor, 'sessions_scheduled', 'trainer_clients', v_link.id,
      jsonb_build_object('days', to_jsonb(v_booked), 'start', p_start, 'minutes', p_minutes));
  end if;
end;
$$;

revoke all on function public.trainer_schedule_sessions(uuid, date[], time, int) from public, anon;
grant execute on function public.trainer_schedule_sessions(uuid, date[], time, int) to authenticated;
