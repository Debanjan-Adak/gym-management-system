-- Door rules by plan kind (fingerprint reader, live function process_attendance_event):
--   GYM       Mon-Sat; Sunday (yoga only) needs a free yoga class, one is used per Sunday; none left -> declined
--   YOGA      Saturday and Sunday only
--   GYM_YOGA  every day
-- A member with no active membership is left to the existing expiry rule. Staff are not affected.

create function private.entry_day_refusal(p_member uuid, p_ts timestamptz)
returns text language plpgsql stable security definer set search_path = '' as $$
declare
  v_day date := (p_ts at time zone 'Asia/Kolkata')::date;
  v_dow int := extract(isodow from v_day);
  v_sub public.subscriptions;
begin
  v_sub := private.current_subscription(p_member, v_day);
  if v_sub.id is null then return null; end if;
  if v_sub.plan_kind = 'YOGA' and v_dow not in (6, 7) then return 'yoga_weekends_only'; end if;
  if v_sub.plan_kind = 'GYM' and v_dow = 7 then
    if exists (select 1 from public.yoga_class_events e
                where e.member_user_id = p_member and e.reason = 'SUNDAY_ENTRY'
                  and (e.created_at at time zone 'Asia/Kolkata')::date = v_day) then
      return null; -- already used today's class
    end if;
    if v_sub.yoga_classes_left <= 0 then return 'no_yoga_class_left'; end if;
  end if;
  return null;
end;
$$;
revoke all on function private.entry_day_refusal(uuid, timestamptz) from public, anon, authenticated;

create function private.use_sunday_class(p_member uuid, p_ts timestamptz)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_day date := (p_ts at time zone 'Asia/Kolkata')::date;
  v_sub public.subscriptions;
begin
  if extract(isodow from v_day) <> 7 then return; end if;
  v_sub := private.current_subscription(p_member, v_day);
  if v_sub.id is null or v_sub.plan_kind <> 'GYM' or v_sub.yoga_classes_left <= 0 then return; end if;
  if exists (select 1 from public.yoga_class_events e
              where e.member_user_id = p_member and e.reason = 'SUNDAY_ENTRY'
                and (e.created_at at time zone 'Asia/Kolkata')::date = v_day) then
    return;
  end if;
  update public.subscriptions set yoga_classes_left = yoga_classes_left - 1 where id = v_sub.id;
  insert into public.yoga_class_events (member_user_id, subscription_id, delta, reason, created_at)
  values (p_member, v_sub.id, -1, 'SUNDAY_ENTRY', p_ts);
end;
$$;
revoke all on function private.use_sunday_class(uuid, timestamptz) from public, anon, authenticated;

do $do$
declare d text;
begin
  d := pg_get_functiondef('public.process_attendance_event(text,text,text,uuid,public.attendance_event_type,bigint,timestamptz,text)'::regprocedure);
  if position('entry_day_refusal' in d) = 0 then
    if position(E'    else\n      insert into public.attendance_sessions (member_user_id, entry_event_id, check_in, status)' in d) = 0 then
      raise exception 'process_attendance_event anchor not found';
    end if;
    d := replace(d,
      E'    else\n      insert into public.attendance_sessions (member_user_id, entry_event_id, check_in, status)',
      E'    elsif v_kind = ''MEMBER'' and private.entry_day_refusal(v_member, v_ts) is not null then\n'
      || E'      v_status := ''REJECTED''; v_reason := private.entry_day_refusal(v_member, v_ts);\n'
      || E'    else\n'
      || E'      if v_kind = ''MEMBER'' then perform private.use_sunday_class(v_member, v_ts); end if;\n'
      || E'      insert into public.attendance_sessions (member_user_id, entry_event_id, check_in, status)');
    execute d;
  end if;
end
$do$;
