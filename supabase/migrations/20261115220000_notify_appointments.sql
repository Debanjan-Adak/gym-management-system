-- Tell a member when a training session is booked, moved or cancelled.
-- A trigger (not app code) so it fires whoever books it: the trainer, the front desk or the owner.
-- Additive: one trigger function (SECURITY DEFINER, empty search_path) and one trigger on training_appointments.
-- Times in the message are in Indian time.

create or replace function private.notify_appointment()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_when text := to_char(new.starts_at at time zone 'Asia/Kolkata', 'Dy DD Mon, HH12:MI AM');
begin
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

drop trigger if exists training_appointments_notify on public.training_appointments;
create trigger training_appointments_notify
  after insert or update on public.training_appointments
  for each row execute function private.notify_appointment();
