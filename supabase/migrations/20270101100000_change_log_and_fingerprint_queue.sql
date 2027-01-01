-- Change log: every change to plans, bill settings, gym details, equipment, holidays, groups, pay, shifts, sessions and
-- workouts is recorded, and a sale records its full price and discount. Linking a finger takes the person off the waiting list.
-- Adds only: no table, policy or stored row is changed.
--
-- Undo: drop the triggers named *_log and member_device_mappings_clear_queue, then private.log_change(), private.log_touch()
-- and private.clear_fingerprint_queue(); in the three sale functions take the 'price' and 'discount' keys out again.

set local lock_timeout = '5s';

-- Arguments: 0 the word actions start with, 1 the column holding its name, 2 the column holding the person it is about,
-- 3 columns whose old and new values are kept, 4 columns only named as changed (free text and pictures stay out of the log).
create or replace function private.log_change() returns trigger
language plpgsql security definer set search_path to ''
as $function$
declare
  v_actor uuid := (select auth.uid());
  v_old jsonb := case when tg_op = 'INSERT' then '{}'::jsonb else to_jsonb(old) end;
  v_new jsonb := case when tg_op = 'DELETE' then '{}'::jsonb else to_jsonb(new) end;
  v_row jsonb := case when tg_op = 'DELETE' then v_old else v_new end;
  v_changes jsonb := '{}'::jsonb;
  v_col text;
begin
  -- Nightly jobs are not a person's change.
  if v_actor is null then return null; end if;
  foreach v_col in array string_to_array(tg_argv[3], ',') loop
    if coalesce(v_old -> v_col, 'null') is distinct from coalesce(v_new -> v_col, 'null') then
      v_changes := v_changes || jsonb_build_object(v_col, jsonb_build_array(left(v_old ->> v_col, 200), left(v_new ->> v_col, 200)));
    end if;
  end loop;
  foreach v_col in array string_to_array(tg_argv[4], ',') loop
    if coalesce(v_old -> v_col, 'null') is distinct from coalesce(v_new -> v_col, 'null') then
      v_changes := v_changes || jsonb_build_object(v_col, true);
    end if;
  end loop;
  -- Saved without changing anything.
  if tg_op = 'UPDATE' and v_changes = '{}'::jsonb then return null; end if;

  insert into public.audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
  values (v_actor, tg_argv[0] || case tg_op when 'INSERT' then '_added' when 'UPDATE' then '_changed' else '_deleted' end, tg_table_name,
          case when v_row ->> 'id' ~ '^[0-9a-f]{8}-' then (v_row ->> 'id')::uuid when tg_argv[2] <> '' then (v_row ->> tg_argv[2])::uuid end,
          jsonb_strip_nulls(jsonb_build_object('name', nullif(v_row ->> nullif(tg_argv[1], ''), ''), 'member', v_row ->> nullif(tg_argv[2], '')))
            || jsonb_build_object('changes', v_changes));
  return null;
end;
$function$;

-- Saves that write many rows at once (a week of shifts, people in a group) make one entry. Arguments: 0 the action, 1 the id column.
create or replace function private.log_touch() returns trigger
language plpgsql security definer set search_path to ''
as $function$
declare
  v_actor uuid := (select auth.uid());
  v_id uuid := ((case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end) ->> tg_argv[1])::uuid;
  v_name text;
begin
  if v_actor is null or (tg_op = 'UPDATE' and to_jsonb(old) = to_jsonb(new)) then return null; end if;
  if tg_table_name = 'member_group_members' then
    select g.name into v_name from public.member_groups g where g.id = v_id;
    -- The group itself was deleted, which has its own entry.
    if v_name is null then return null; end if;
  end if;
  if not exists (select 1 from public.audit_logs a where a.actor_user_id = v_actor and a.created_at = now() and a.action = tg_argv[0] and a.entity_id = v_id) then
    insert into public.audit_logs (actor_user_id, action, entity_type, entity_id, metadata, created_at)
    values (v_actor, tg_argv[0], tg_table_name, v_id, jsonb_strip_nulls(jsonb_build_object('name', v_name)), now());
  end if;
  return null;
end;
$function$;

revoke all on function private.log_change() from public, anon, authenticated;
revoke all on function private.log_touch() from public, anon, authenticated;

create trigger membership_plans_log after insert or update or delete on public.membership_plans for each row
  execute function private.log_change('plan', 'name', '', 'name,price,duration_days,kind,is_active,is_renewal,free_yoga_classes,carry_over_yoga', 'description');
create trigger service_plans_log after insert or update or delete on public.service_plans for each row
  execute function private.log_change('service', 'name', '', 'name,price,duration_days,kind,is_active', 'description');
-- next_invoice_number moves with every bill and is left out.
create trigger billing_settings_log after update on public.billing_settings for each row
  execute function private.log_change('billing_settings', '', '', 'business_name,billing_address,gstin,invoice_prefix,tax_label,tax_percent,prices_include_tax,auto_renewal_invoices,renewal_invoice_days_before,auto_pt_invoices', 'invoice_header,invoice_footer');
create trigger gym_public_profile_log after update on public.gym_public_profile for each row
  execute function private.log_change('gym_details', '', '', 'gym_name,address,city,state,postal_code,public_phone,public_email,website_url,closed_weekdays', 'description,logo_path');
create trigger equipment_log after insert or update or delete on public.equipment for each row
  execute function private.log_change('equipment', 'name', '', 'name,category,brand,model,status,is_public', 'public_description,image_path');
create trigger gym_closures_log after insert or update or delete on public.gym_closures for each row
  execute function private.log_change('holiday', 'closed_on', '', 'closed_on,reason', '');
create trigger member_groups_log after insert or update or delete on public.member_groups for each row
  execute function private.log_change('group', 'name', '', 'name', '');
create trigger member_group_members_log after insert or delete on public.member_group_members for each row
  execute function private.log_touch('group_people_changed', 'group_id');
create trigger staff_pay_settings_log after insert or update or delete on public.staff_pay_settings for each row
  execute function private.log_change('pay', '', 'user_id', 'monthly_salary,cut_mode,cut_percent,flat_after_count,grace_minutes,count_late,count_early,count_short,count_absent,absent_mode,counting_from', '');
create trigger staff_shifts_log after insert or update or delete on public.staff_shifts for each row
  execute function private.log_touch('shifts_changed', 'user_id');
create trigger staff_day_overrides_log after insert or update or delete on public.staff_day_overrides for each row
  execute function private.log_change('staff_day', 'work_date', 'user_id', 'kind,check_in,check_out', 'note');
-- Booking is already logged by trainer_schedule_sessions.
create trigger training_appointments_log after update on public.training_appointments for each row
  execute function private.log_change('session', '', 'member_user_id', 'starts_at,ends_at,status', 'trainer_notes');
create trigger workout_sessions_log after insert or update or delete on public.workout_sessions for each row
  execute function private.log_change('workout', 'title', 'member_user_id', 'title,session_date,status', 'trainer_notes');

-- The sale functions keep their text; only what they log grows. Stops if the live text is not what was reviewed.
do $patch$
declare
  v_fix record;
  v_def text;
begin
  for v_fix in select * from (values
    ('private.start_membership(uuid,uuid,date,numeric,text,uuid)', $$'amount', v_sub.final_amount)$$, $$'amount', v_sub.final_amount, 'price', v_sub.price_at_purchase, 'discount', v_sub.discount_amount)$$),
    ('public.sell_membership(uuid,uuid,date,numeric,public.payment_method,text,uuid,text)', $$'amount', v_sub.final_amount)$$, $$'amount', v_sub.final_amount, 'price', v_sub.price_at_purchase, 'discount', v_sub.discount_amount)$$),
    ('private.issue_invoice(uuid,jsonb,date,text,uuid,text,uuid,boolean)', $$'total', v_total)$$, $$'total', v_total, 'price', v_subtotal, 'discount', v_discount)$$)
  ) f(fn, was, becomes) loop
    v_def := pg_get_functiondef(v_fix.fn::regprocedure);
    if (length(v_def) - length(replace(v_def, v_fix.was, ''))) / length(v_fix.was) <> 1 then
      raise exception '% is not the text that was reviewed', v_fix.fn;
    end if;
    execute replace(v_def, v_fix.was, v_fix.becomes);
  end loop;
end;
$patch$;

-- A linked finger takes the person off the waiting list. An entry the reader is saving right now, or has saved, is left to the reader:
-- its number must stay taken.
create or replace function private.clear_fingerprint_queue() returns trigger
language plpgsql security definer set search_path to ''
as $function$
begin
  delete from public.fingerprint_enrollment_queue where member_user_id = new.member_user_id and status = 'QUEUED';
  return null;
end;
$function$;
revoke all on function private.clear_fingerprint_queue() from public, anon, authenticated;
create trigger member_device_mappings_clear_queue after insert or update of member_user_id, is_active on public.member_device_mappings
  for each row when (new.is_active) execute function private.clear_fingerprint_queue();
