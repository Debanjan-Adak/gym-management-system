-- Web push to phones: saved phones, choices, a private queue, the events and nudges that fill it, and the sender's two calls.
-- Additive: new tables, functions and triggers. One existing table, public.gym_public_profile, gets two columns
-- (opens_at, closes_at) that the owner may update. No existing function, policy or grant is changed.
-- Uses public.user_devices as it is (push_token holds the browser's subscription as JSON).
--
-- Before it sends anything: deploy the send-push function and put the same secret in the function's secrets
-- (PUSH_SEND_SECRET) and in Vault (push_send_secret). Without the Vault secret the queue just waits and expires.
--
-- Undo, in this order:
--   select cron.unschedule('push-send'); select cron.unschedule('push-schedule');
--   drop trigger push_on_notification on public.notifications;
--   drop trigger push_on_session on public.training_appointments;
--   drop trigger push_on_client on public.trainer_clients;
--   drop trigger push_on_message on public.messages;
--   drop trigger push_on_complaint on public.complaints;
--   drop trigger push_on_signup on public.registration_requests;
--   drop trigger push_on_equipment on public.equipment_issues;
--   drop function public.push_save(jsonb), public.push_remove(text), public.push_state(text), public.push_tapped(uuid),
--     public.push_claim(integer), public.push_done(uuid, boolean, uuid[]);
--   drop function private.push_from_notification(), private.push_from_session(), private.push_from_client(),
--     private.push_from_message(), private.push_from_complaint(), private.push_from_signup(), private.push_from_equipment(),
--     private.push_staff(public.app_role[], text, text, jsonb, text, text, interval, text, boolean),
--     private.push_add(uuid, text, text, jsonb, text, interval, text, text, boolean, timestamptz),
--     private.push_schedule(timestamptz), private.push_nudges(timestamptz), private.push_nudge(uuid, text, timestamptz),
--     private.push_paused(uuid, text), private.push_claim_at(integer, timestamptz), private.push_still_true(uuid, timestamptz),
--     private.push_open_day(date), private.push_diet(uuid), private.push_protein_left(uuid, timestamptz), private.protein_target_for(numeric, numeric, text[], integer),
--     private.push_kick();
--   drop table private.push_outbox, private.push_rank, public.push_choices;
--   alter table public.gym_public_profile drop constraint gym_public_profile_hours, drop column opens_at, drop column closes_at;
--   drop index public.user_devices_user_active_idx;
--   delete from public.user_devices;   -- only web push rows are in it
--   (pg_net can stay; vault secret: delete from vault.secrets where name = 'push_send_secret';)

create extension if not exists pg_net;

-- ---------------------------------------------------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------------------------------------------------

-- One row per person per kind they have touched. No row means on.
create table public.push_choices (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null check (kind in ('sessions', 'plan', 'messages', 'complaints', 'coming', 'food', 'protein', 'board',
                                     'clients', 'signups', 'device', 'equipment', 'day')),
  is_off boolean not null default true,
  -- A reminder kind that stopped itself counts again from here.
  changed_at timestamptz not null default now(),
  primary key (user_id, kind)
);
alter table public.push_choices enable row level security;
create policy push_choices_own on public.push_choices for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
revoke all on public.push_choices from public, anon, authenticated;
grant select, insert, update, delete on public.push_choices to authenticated;

create index user_devices_user_active_idx on public.user_devices (user_id) where is_active;

-- The queue, and the record of what was sent. Texts are not stored: send-push writes them from event and data.
create table private.push_outbox (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null,
  event text not null,
  data jsonb not null default '{}'::jsonb,
  path text not null,
  tag text not null,
  dedupe text,
  due_at timestamptz not null default now(),
  expires_at timestamptz not null,
  attempts integer not null default 0,
  claimed_until timestamptz,
  sent_at timestamptz,
  dropped_at timestamptz,
  tapped_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index push_outbox_dedupe_idx on private.push_outbox (user_id, dedupe) where dedupe is not null;
create index push_outbox_due_idx on private.push_outbox (due_at) where sent_at is null and dropped_at is null;
create index push_outbox_user_idx on private.push_outbox (user_id, kind, created_at);

-- Opening hours, set by the owner. They drive the reader alert and the closing line. Everyone may already read this
-- table and only the owner passes its update policy; updates are granted column by column.
alter table public.gym_public_profile
  add column opens_at time not null default '06:00',
  add column closes_at time not null default '22:00',
  add constraint gym_public_profile_hours check (opens_at < closes_at);
grant update (opens_at, closes_at) on public.gym_public_profile to authenticated;

-- The yoga board keeps no earlier ranks, so one is noted each time it is looked at.
create table private.push_rank (
  user_id uuid not null references auth.users (id) on delete cascade,
  taken_on date not null,
  rank integer not null,
  primary key (user_id, taken_on)
);

alter table private.push_outbox enable row level security;
alter table private.push_rank enable row level security;
revoke all on private.push_outbox, private.push_rank from public, anon, authenticated;

-- Five reminders of one kind in a row without a tap: that kind stops until one is tapped, or it is switched on again.
create function private.push_paused(p_user uuid, p_kind text)
returns boolean language sql stable security definer set search_path = '' as $$
  select count(*) = 5 and bool_and(x.tapped_at is null)
    from (select o.tapped_at from private.push_outbox o
           where o.user_id = p_user and o.kind = p_kind and o.data ? 'nudge' and o.sent_at is not null
             and o.sent_at > coalesce((select c.changed_at from public.push_choices c where c.user_id = p_user and c.kind = p_kind), '-infinity')
           order by o.sent_at desc limit 5) x;
$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- A phone
-- ---------------------------------------------------------------------------------------------------------------------

create function public.push_save(p_subscription jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := (select auth.uid());
  v_endpoint text := p_subscription ->> 'endpoint';
  v_key text := p_subscription -> 'keys' ->> 'p256dh';
  v_auth text := p_subscription -> 'keys' ->> 'auth';
begin
  if v_actor is null then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  -- Only real push services, so a made-up address can never make the sender call something else.
  if v_endpoint is null or length(v_endpoint) > 1000
     or v_endpoint !~ '^https://((fcm|android)\.googleapis\.com|([a-z0-9-]+\.)*(push\.services\.mozilla\.com|push\.apple\.com|notify\.windows\.com))/[^[:space:]]+$'
     or coalesce(v_key, '') !~ '^[A-Za-z0-9_-]{80,100}={0,2}$'
     or coalesce(v_auth, '') !~ '^[A-Za-z0-9_-]{16,40}={0,2}$' then
    raise exception 'This phone cannot be used for notifications' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('push:' || v_endpoint, 0));
  -- One phone belongs to one person: whoever saves it last.
  delete from public.user_devices d where d.push_token::jsonb ->> 'endpoint' = v_endpoint;
  insert into public.user_devices (user_id, platform, push_token)
  values (v_actor, 'WEB', jsonb_build_object('endpoint', v_endpoint, 'keys', jsonb_build_object('p256dh', v_key, 'auth', v_auth))::text);
  delete from public.user_devices d
   where d.user_id = v_actor
     and d.id not in (select k.id from public.user_devices k where k.user_id = v_actor order by k.last_seen_at desc limit 10);
end;
$$;

create function public.push_remove(p_endpoint text)
returns void language sql security definer set search_path = '' as $$
  delete from public.user_devices d
   where d.user_id = (select auth.uid()) and d.push_token::jsonb ->> 'endpoint' = p_endpoint;
$$;

-- What the settings show. Never returns an endpoint or a key.
create function public.push_state(p_endpoint text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'on', exists (select 1 from public.user_devices d
                   where d.user_id = (select auth.uid()) and d.is_active and d.push_token::jsonb ->> 'endpoint' = p_endpoint),
    'off', coalesce((select jsonb_agg(c.kind) from public.push_choices c where c.user_id = (select auth.uid()) and c.is_off), '[]'::jsonb),
    'paused', coalesce((select jsonb_agg(k) from unnest(array['coming', 'food', 'protein', 'board']) as k
                         where private.push_paused((select auth.uid()), k)), '[]'::jsonb));
$$;

create function public.push_tapped(p_id uuid)
returns void language sql security definer set search_path = '' as $$
  update private.push_outbox set tapped_at = now()
   where id = p_id and user_id = (select auth.uid()) and tapped_at is null;
$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- Putting something in the queue
-- ---------------------------------------------------------------------------------------------------------------------

create function private.push_add(
  p_user uuid, p_kind text, p_event text, p_data jsonb, p_path text, p_life interval,
  p_dedupe text default null, p_tag text default null, p_merge boolean default false, p_due timestamptz default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_due timestamptz := coalesce(p_due, now() + case when p_merge then interval '2 minutes' else interval '0' end);
begin
  if p_user is null
     or not exists (select 1 from public.user_devices d where d.user_id = p_user and d.is_active)
     or exists (select 1 from public.push_choices c where c.user_id = p_user and c.kind = p_kind and c.is_off) then
    return;
  end if;
  -- Several of one kind within a few minutes become one message with a count.
  if p_merge then
    update private.push_outbox o
       set data = o.data || jsonb_build_object('n', coalesce((o.data ->> 'n')::int, 1) + 1)
     where o.id = (select w.id from private.push_outbox w
                    where w.user_id = p_user and w.kind = p_kind and w.event = p_event and w.sent_at is null
                      and w.dropped_at is null and w.claimed_until is null
                    limit 1 for update skip locked);
    if found then return; end if;
  end if;
  insert into private.push_outbox (user_id, kind, event, data, path, tag, dedupe, due_at, expires_at)
  values (p_user, p_kind, p_event, p_data, p_path, coalesce(p_tag, p_kind), p_dedupe, v_due, v_due + p_life)
  on conflict (user_id, dedupe) where dedupe is not null do nothing;
end;
$$;

-- The owner (and with RECEPTIONIST in the list, the front desk), never the person who just did it.
create function private.push_staff(
  p_roles public.app_role[], p_kind text, p_event text, p_data jsonb, p_owner_path text, p_desk_path text,
  p_life interval, p_dedupe text default null, p_merge boolean default false)
returns void language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  for r in
    select u.user_id, bool_or(u.role = 'OWNER') as owner
      from public.user_roles u
     where u.role = any (p_roles) and u.status = 'ACTIVE' and u.user_id is distinct from (select auth.uid())
     group by u.user_id
  loop
    perform private.push_add(r.user_id, p_kind, p_event, p_data, case when r.owner then p_owner_path else p_desk_path end,
                             p_life, p_dedupe, null, p_merge);
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- Events. Every trigger catches its own errors: a notification can never stop the thing that caused it.
-- ---------------------------------------------------------------------------------------------------------------------

create function private.push_from_notification()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_kind text; v_event text; v_path text; v_data jsonb := '{}'::jsonb; v_life interval := interval '24 hours';
  v_local timestamp := now() at time zone 'Asia/Kolkata';
  v_due timestamptz; v_start timestamptz;
begin
  -- Never about their own tap.
  if new.user_id is not distinct from (select auth.uid()) then return null; end if;
  if not exists (select 1 from public.user_devices d where d.user_id = new.user_id and d.is_active) then return null; end if;

  if new.notification_type = 'appointment' then
    v_kind := 'sessions'; v_path := '/member/dashboard';
    v_event := case when new.title ilike '%cancelled%' then 'session_cancelled'
                    when new.title ilike '%moved%' then 'session_moved' else 'session_booked' end;
    select a.starts_at into v_start from public.training_appointments a where a.id = (new.data ->> 'appointment_id')::uuid;
    if v_start is not null then
      v_data := jsonb_build_object('starts_at', v_start);
      v_life := greatest(v_start - now(), interval '0');
    elsif jsonb_typeof(new.data -> 'days') = 'array' then
      v_data := jsonb_build_object('n', jsonb_array_length(new.data -> 'days'));
    end if;
  elsif new.notification_type = 'membership' then
    v_kind := 'plan'; v_event := 'plan_saved'; v_path := '/member/membership';
  elsif new.notification_type = 'renewal_reminder' then
    v_kind := 'plan'; v_event := 'plan_ending'; v_path := '/member/membership';
    select jsonb_build_object('end_date', s.end_date) into v_data from public.subscriptions s where s.id = (new.data ->> 'subscription_id')::uuid;
  elsif new.notification_type = 'invoice' then
    v_kind := 'plan'; v_path := '/member/membership';
    v_event := case when new.data ? 'payment_id' or new.title = 'Payment received' then 'payment' else 'bill' end;
  elsif new.notification_type in ('complaint_status', 'complaint_action', 'complaint_share') then
    v_kind := 'complaints'; v_event := 'complaint_answered';
    v_path := '/member/complaints/' || (new.data ->> 'complaint_id');
  else
    return null;
  end if;

  -- The nightly jobs write bills and reminders just after midnight. Those wait for the morning.
  if (select auth.uid()) is null and v_kind <> 'sessions' and (v_local::time >= '21:00' or v_local::time < '07:00') then
    v_due := ((v_local::date + case when v_local::time >= '21:00' then 1 else 0 end) + time '07:00') at time zone 'Asia/Kolkata';
  end if;
  perform private.push_add(new.user_id, v_kind, v_event, coalesce(v_data, '{}'::jsonb), v_path, v_life, null, null, false, v_due);
  return null;
exception when others then
  raise warning 'push_from_notification %', sqlstate;
  return null;
end;
$$;
create trigger push_on_notification after insert on public.notifications
  for each row execute function private.push_from_notification();

-- The trainer's side of a session someone else booked, moved or cancelled.
create function private.push_from_session()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_event text; v_name text;
begin
  if new.trainer_user_id is not distinct from (select auth.uid()) then return null; end if;
  if tg_op = 'INSERT' then
    if new.status = 'SCHEDULED' then v_event := 'client_session_booked'; end if;
  elsif new.status = 'CANCELLED' and old.status is distinct from 'CANCELLED' then
    v_event := 'client_session_cancelled';
  elsif new.status = 'SCHEDULED' and new.starts_at is distinct from old.starts_at then
    v_event := 'client_session_moved';
  end if;
  if v_event is null or new.starts_at <= now() then return null; end if;
  select split_part(btrim(coalesce(p.full_name, '')), ' ', 1) into v_name from public.profiles p where p.id = new.member_user_id;
  perform private.push_add(new.trainer_user_id, 'sessions', v_event,
    jsonb_build_object('name', coalesce(v_name, ''), 'starts_at', new.starts_at), '/trainer/schedule', new.starts_at - now());
  return null;
exception when others then
  raise warning 'push_from_session %', sqlstate;
  return null;
end;
$$;
create trigger push_on_session after insert or update on public.training_appointments
  for each row execute function private.push_from_session();

create function private.push_from_client()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_name text;
begin
  if new.status <> 'ACTIVE' or new.trainer_user_id is not distinct from (select auth.uid()) then return null; end if;
  select split_part(btrim(coalesce(p.full_name, '')), ' ', 1) into v_name from public.profiles p where p.id = new.member_user_id;
  perform private.push_add(new.trainer_user_id, 'clients', 'client_new', jsonb_build_object('name', coalesce(v_name, '')),
    '/trainer/clients', interval '24 hours', null, null, true);
  return null;
exception when others then
  raise warning 'push_from_client %', sqlstate;
  return null;
end;
$$;
create trigger push_on_client after insert on public.trainer_clients
  for each row execute function private.push_from_client();

-- A new message, said once per conversation until it is opened. Only between a trainer and their client.
create function private.push_from_message()
returns trigger language plpgsql security definer set search_path = '' as $$
declare r record; v_name text; v_tag text := 'messages:' || new.conversation_id::text;
begin
  if new.message_type = 'SYSTEM' then return null; end if;
  for r in
    select cp.user_id, cp.last_read_at,
           exists (select 1 from public.trainer_clients t where t.status = 'ACTIVE' and t.trainer_user_id = cp.user_id and t.member_user_id = new.sender_user_id) as to_trainer,
           exists (select 1 from public.trainer_clients t where t.status = 'ACTIVE' and t.trainer_user_id = new.sender_user_id and t.member_user_id = cp.user_id) as to_member
      from public.conversation_participants cp
      join public.conversations c on c.id = cp.conversation_id and c.conversation_type = 'DIRECT'
     where cp.conversation_id = new.conversation_id and cp.user_id <> new.sender_user_id and cp.left_at is null
  loop
    continue when not (r.to_trainer or r.to_member);
    continue when exists (select 1 from private.push_outbox o where o.user_id = r.user_id and o.tag = v_tag
                            and o.dropped_at is null and o.created_at > coalesce(r.last_read_at, '-infinity'));
    select split_part(btrim(coalesce(p.full_name, '')), ' ', 1) into v_name from public.profiles p where p.id = new.sender_user_id;
    perform private.push_add(r.user_id, 'messages',
      case when r.to_trainer then 'client_message' else 'trainer_message' end,
      case when r.to_trainer then jsonb_build_object('name', coalesce(v_name, '')) else '{}'::jsonb end
        || jsonb_build_object('conversation', new.conversation_id),
      case when r.to_trainer then '/trainer/chat/' else '/member/chat/' end || new.conversation_id::text,
      interval '24 hours', null, v_tag);
  end loop;
  return null;
exception when others then
  raise warning 'push_from_message %', sqlstate;
  return null;
end;
$$;
create trigger push_on_message after insert on public.messages
  for each row execute function private.push_from_message();

create function private.push_from_complaint()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform private.push_staff(array['OWNER']::public.app_role[], 'complaints', 'complaint_new', '{}'::jsonb,
    '/owner/complaints', '/owner/complaints', interval '24 hours', null, true);
  return null;
exception when others then
  raise warning 'push_from_complaint %', sqlstate;
  return null;
end;
$$;
create trigger push_on_complaint after insert on public.complaints
  for each row execute function private.push_from_complaint();

create function private.push_from_signup()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'PENDING_REVIEW' then
    perform private.push_staff(array['OWNER', 'RECEPTIONIST']::public.app_role[], 'signups', 'signup_new', '{}'::jsonb,
      '/owner/registrations', '/reception/registrations', interval '24 hours', null, true);
  end if;
  return null;
exception when others then
  raise warning 'push_from_signup %', sqlstate;
  return null;
end;
$$;
create trigger push_on_signup after insert on public.registration_requests
  for each row execute function private.push_from_signup();

-- The front desk has no equipment page, so this is the owner's.
create function private.push_from_equipment()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform private.push_staff(array['OWNER']::public.app_role[], 'equipment', 'equipment_new', '{}'::jsonb,
    '/owner/equipment', '/owner/equipment', interval '24 hours', null, true);
  return null;
exception when others then
  raise warning 'push_from_equipment %', sqlstate;
  return null;
end;
$$;
create trigger push_on_equipment after insert on public.equipment_issues
  for each row execute function private.push_from_equipment();

-- ---------------------------------------------------------------------------------------------------------------------
-- The daily protein target: the same sum as computeTarget in src/features/nutrition/nutrition-api.ts
-- (cases in supabase/tests/push_protein_cases.sql hold the two together).
-- ---------------------------------------------------------------------------------------------------------------------

create function private.protein_target_for(p_height numeric, p_weight numeric, p_goals text[], p_age integer)
returns integer language sql immutable set search_path = '' as $$
  with v as (
    select p_weight::float8 as w, (p_height::float8 / 100) * (p_height::float8 / 100) as m2,
           'FAT_LOSS' = any (coalesce(p_goals, '{}')) as lose,
           coalesce(p_goals, '{}') && array['MUSCLE_GAIN', 'WEIGHT_GAIN'] as gain)
  select floor(least(w, 25 * m2 + 0.25 * (w - 25 * m2))
               * (case when lose and not gain and not (w / m2 < 18.5 or p_age < 18) then 2.0 else 1.8 end)::float8 + 0.5)::int
    from v;
$$;

-- Grams still to eat today, or null when there is nothing honest to say: no target, nothing logged, or close enough.
create function private.push_protein_left(p_user uuid, p_now timestamptz)
returns integer language sql stable security definer set search_path = '' as $$
  with t as (
    select private.protein_target_for(h.height_cm, h.weight_kg, h.goals,
             floor(extract(epoch from (p_now - (p.date_of_birth::timestamp at time zone 'UTC'))) / (365.25 * 86400))::int) as target
      from public.profiles p join public.member_health_profiles h on h.user_id = p.id
     where p.id = p_user and p.date_of_birth is not null and h.height_cm > 0 and h.weight_kg > 0),
  e as (
    select sum(n.grams / 100 * f.protein_g) as eaten, count(*) as logged
      from public.nutrition_entries n join public.foods f on f.id = n.food_id
     where n.member_user_id = p_user and n.eaten_on = (p_now at time zone 'Asia/Kolkata')::date)
  select case when e.logged > 0 and t.target - e.eaten >= 0.15 * t.target then round(t.target - e.eaten)::int end from t, e;
$$;

-- Which foods may be named. Unknown, or an allergy written down: only what suits everyone.
create function private.push_diet(p_user uuid)
returns text language sql stable security definer set search_path = '' as $$
  select case when coalesce(lower(btrim(h.allergies)), '') in ('', 'no', 'none', 'nil', 'na') then h.diet end
    from public.member_health_profiles h where h.user_id = p_user;
$$;

create function private.push_open_day(p_day date)
returns boolean language sql stable security definer set search_path = '' as $$
  select not exists (select 1 from public.gym_closures c where c.closed_on = p_day)
     and not (extract(isodow from p_day)::int = any (coalesce((select closed_weekdays from public.gym_public_profile limit 1), '{}')));
$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- Reminders ("nudges"): phone only, one a day at most, 7:00 to 21:00.
-- ---------------------------------------------------------------------------------------------------------------------

-- One member, one kind. Returns true when something was queued.
create function private.push_nudge(p_user uuid, p_kind text, p_now timestamptz)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  v_local timestamp := p_now at time zone 'Asia/Kolkata';
  v_day date := (p_now at time zone 'Asia/Kolkata')::date;
  v_time time := (p_now at time zone 'Asia/Kolkata')::time;
  v_plan text; v_weekend boolean; v_usual time; v_from time; v_n integer; v_streak integer; v_left integer;
  v_data jsonb := jsonb_build_object('nudge', true); v_event text := p_kind; v_path text; v_until time;
  v_rank integer; v_prev integer; v_value integer; v_next_rank integer; v_next_value integer; v_came boolean; v_claims text; v_sub text;
begin
  if v_time < '07:00' or v_time >= '21:00' then return false; end if;
  if (p_kind = 'food' and (v_time < '09:30' or v_time >= '10:15'))
     or (p_kind = 'protein' and (v_time < '19:30' or v_time >= '20:15'))
     or (p_kind = 'board' and (v_time < '17:00' or v_time >= '17:10')) then
    return false;
  end if;
  -- An active role, a plan running today (never frozen or ended), a phone, the kind on, and nothing sent yet today.
  select s.plan_kind into v_plan from public.subscriptions s
   where s.member_user_id = p_user and s.status = 'ACTIVE' and v_day between s.start_date and s.end_date limit 1;
  if v_plan is null
     or not exists (select 1 from public.user_roles r where r.user_id = p_user and r.role = 'MEMBER' and r.status = 'ACTIVE')
     or not exists (select 1 from public.user_devices d where d.user_id = p_user and d.is_active)
     or exists (select 1 from public.push_choices c where c.user_id = p_user and c.kind = p_kind and c.is_off)
     or exists (select 1 from private.push_outbox o where o.user_id = p_user and o.data ? 'nudge'
                  and (o.created_at at time zone 'Asia/Kolkata')::date = v_day)
     or private.push_paused(p_user, p_kind) then
    return false;
  end if;
  v_came := exists (select 1 from public.attendance_sessions a
                     where a.member_user_id = p_user and (a.status = 'ACTIVE' or (a.check_in at time zone 'Asia/Kolkata')::date = v_day));

  if p_kind = 'coming' then
    v_weekend := extract(isodow from v_day) >= 6;
    if not private.push_open_day(v_day) or v_came
       or (v_plan = 'GYM' and v_weekend) or (v_plan = 'YOGA' and not v_weekend)
       or exists (select 1 from public.arrival_votes a where a.member_user_id = p_user and a.arrival_date = v_day) then
      return false;
    end if;
    -- The usual time: the middle one of the first check-ins on the same sort of day, last 30 days, four visits at least.
    select count(*), percentile_cont(0.5) within group (order by x.s) into v_n, v_value
      from (select extract(epoch from min((a.check_in at time zone 'Asia/Kolkata')::time)) as s
              from public.attendance_sessions a
             where a.member_user_id = p_user
               and (a.check_in at time zone 'Asia/Kolkata')::date between v_day - 30 and v_day - 1
               and (extract(isodow from a.check_in at time zone 'Asia/Kolkata') >= 6) = v_weekend
             group by (a.check_in at time zone 'Asia/Kolkata')::date) x;
    if v_n < 4 then return false; end if;
    v_usual := time '00:00' + make_interval(secs => least(round(v_value / 900.0) * 900, 85500));
    v_from := greatest(case when v_usual >= '02:00' then v_usual - interval '2 hours' else time '00:00' end, time '07:00');
    -- Half an hour's notice at least, and one half-hour window to send it in.
    if v_usual < '07:30' or v_time < v_from or v_time >= v_from + interval '30 minutes' or v_time > v_usual - interval '30 minutes' then
      return false;
    end if;
    v_data := v_data || jsonb_build_object('at', to_char(v_day + v_usual, 'HH24:MI'));
    v_until := v_usual; v_path := '/member/dashboard?vote=1';
    if not v_weekend then
      v_claims := current_setting('request.jwt.claims', true);
      v_sub := current_setting('request.jwt.claim.sub', true);
      perform set_config('request.jwt.claims', json_build_object('sub', p_user)::text, true);
      perform set_config('request.jwt.claim.sub', p_user::text, true);
      select l.value into v_streak from public.member_leaderboard('STREAK', 1) l where l.is_me;
      perform set_config('request.jwt.claims', coalesce(v_claims, ''), true);
      perform set_config('request.jwt.claim.sub', coalesce(v_sub, ''), true);
      if v_streak >= 3 then v_data := v_data || jsonb_build_object('streak', v_streak); end if;
    end if;

  elsif p_kind = 'food' then
    if (select count(distinct n.eaten_on) from public.nutrition_entries n
         where n.member_user_id = p_user and n.eaten_on between v_day - 7 and v_day - 1) < 2
       or exists (select 1 from public.nutrition_entries n where n.member_user_id = p_user and n.eaten_on = v_day and n.meal = 'BREAKFAST') then
      return false;
    end if;
    v_data := v_data || jsonb_build_object('diet', private.push_diet(p_user));
    v_until := '11:00'; v_path := '/member/nutrition';

  elsif p_kind = 'protein' then
    v_left := private.push_protein_left(p_user, p_now);
    if v_left is null then return false; end if;
    v_data := v_data || jsonb_build_object('left', v_left, 'diet', private.push_diet(p_user));
    v_until := '21:00'; v_path := '/member/nutrition';

  elsif p_kind = 'board' then
    if exists (select 1 from private.push_outbox o where o.user_id = p_user and o.kind = 'board' and o.created_at > p_now - interval '7 days') then
      return false;
    end if;
    -- The board as the member sees it, so the place in the message is the place on the screen.
    v_claims := current_setting('request.jwt.claims', true);
    v_sub := current_setting('request.jwt.claim.sub', true);
    perform set_config('request.jwt.claims', json_build_object('sub', p_user)::text, true);
    perform set_config('request.jwt.claim.sub', p_user::text, true);
    if v_plan = 'YOGA' then
      select l.rank into v_rank from public.yoga_leaderboard('ALL', 1) l where l.is_me;
      select k.rank into v_prev from private.push_rank k where k.user_id = p_user and k.taken_on <= v_day - 6 order by k.taken_on desc limit 1;
      v_data := v_data || jsonb_build_object('yoga', true);
    else
      select l.rank, l.previous_rank, l.value into v_rank, v_prev, v_value from public.member_leaderboard('ALL', 1) l where l.is_me;
      select l.rank, l.value into v_next_rank, v_next_value from public.member_leaderboard('ALL', 50) l
       where l.value > v_value and not l.is_me order by l.value limit 1;
    end if;
    perform set_config('request.jwt.claims', coalesce(v_claims, ''), true);
    perform set_config('request.jwt.claim.sub', coalesce(v_sub, ''), true);
    if v_rank is null then return false; end if;
    if v_plan = 'YOGA' then
      insert into private.push_rank (user_id, taken_on, rank) values (p_user, v_day, v_rank)
      on conflict (user_id, taken_on) do nothing;
    end if;
    -- Good news only: into the top ten, up, or one visit from the next place.
    if v_prev is not null and v_rank < v_prev then
      v_event := case when v_rank <= 10 and v_prev > 10 then 'board_top' else 'board_up' end;
      v_data := v_data || jsonb_build_object('rank', v_rank, 'up', v_prev - v_rank);
    elsif v_plan <> 'YOGA' and not v_came and v_next_value = v_value + 1 then
      v_event := 'board_close';
      v_data := v_data || jsonb_build_object('place', v_next_rank);
    else
      return false;
    end if;
    v_until := '21:00'; v_path := '/member/leaderboard';
  else
    return false;
  end if;

  insert into private.push_outbox (user_id, kind, event, data, path, tag, dedupe, due_at, expires_at, created_at)
  values (p_user, p_kind, v_event, v_data, v_path, p_kind, p_kind || ':' || v_day, p_now,
          (v_day + v_until) at time zone 'Asia/Kolkata', p_now)
  on conflict (user_id, dedupe) where dedupe is not null do nothing;
  return found;
end;
$$;

create function private.push_nudges(p_now timestamptz default now())
returns void language plpgsql security definer set search_path = '' as $$
declare r record; v_kind text;
begin
  for r in select distinct d.user_id from public.user_devices d where d.is_active loop
    begin
      foreach v_kind in array array['coming', 'food', 'protein', 'board'] loop
        exit when private.push_nudge(r.user_id, v_kind, p_now);
      end loop;
    exception when others then
      -- One member's bad data must not stop everyone else's.
      raise warning 'push_nudges %', sqlstate;
    end;
  end loop;
end;
$$;

-- Runs every five minutes.
create function private.push_schedule(p_now timestamptz default now())
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_local timestamp := p_now at time zone 'Asia/Kolkata';
  v_day date := (p_now at time zone 'Asia/Kolkata')::date;
  v_time time := (p_now at time zone 'Asia/Kolkata')::time;
  h public.gym_public_profile; r record; v_visits integer; v_payments integer;
begin
  select * into h from public.gym_public_profile where id = 1;

  -- A session in the next hour (member) or half hour (trainer). One booked inside that time was just announced.
  for r in
    select a.id, a.member_user_id, a.trainer_user_id, a.starts_at, a.created_at,
           split_part(btrim(coalesce(m.full_name, '')), ' ', 1) as member_name,
           split_part(btrim(coalesce(t.full_name, '')), ' ', 1) as trainer_name
      from public.training_appointments a
      left join public.profiles m on m.id = a.member_user_id
      left join public.profiles t on t.id = a.trainer_user_id
     where a.status = 'SCHEDULED' and a.starts_at > p_now and a.starts_at <= p_now + interval '60 minutes'
  loop
    if r.created_at <= r.starts_at - interval '60 minutes' then
      perform private.push_add(r.member_user_id, 'sessions', 'session_reminder',
        jsonb_build_object('appointment', r.id, 'starts_at', r.starts_at, 'name', r.trainer_name), '/member/dashboard',
        r.starts_at - p_now, 'rem:' || r.id || ':' || extract(epoch from r.starts_at)::bigint, null, false, p_now);
    end if;
    if r.starts_at <= p_now + interval '30 minutes' and r.created_at <= r.starts_at - interval '30 minutes' then
      perform private.push_add(r.trainer_user_id, 'sessions', 'client_session_reminder',
        jsonb_build_object('appointment', r.id, 'starts_at', r.starts_at, 'name', r.member_name), '/trainer/schedule',
        r.starts_at - p_now, 'rem:' || r.id || ':' || extract(epoch from r.starts_at)::bigint, null, false, p_now);
    end if;
  end loop;

  -- A fingerprint reader silent for 15 minutes in opening hours. The key holds its last signal: once per outage.
  if private.push_open_day(v_day) and v_time >= h.opens_at + interval '15 minutes' and v_time < h.closes_at then
    for r in
      select d.id, d.last_heartbeat_at from public.devices d
       where d.status = 'ACTIVE' and d.last_heartbeat_at < p_now - interval '15 minutes'
         and d.last_heartbeat_at > p_now - interval '24 hours'
    loop
      perform private.push_staff(array['OWNER', 'RECEPTIONIST']::public.app_role[], 'device', 'device_offline',
        jsonb_build_object('device', r.id), '/owner/devices', '/reception/fingerprints', interval '1 hour',
        'device:' || r.id || ':' || extract(epoch from r.last_heartbeat_at)::bigint);
    end loop;
  end if;

  -- One line at closing time. No later than 23:50: the job runs every 5 minutes and the day ends at midnight.
  if v_time >= least(h.closes_at, '23:50') and v_time - least(h.closes_at, '23:50') < interval '1 hour' then
    -- Members' visits: trainers and staff on the reader are not counted.
    select count(*) into v_visits from public.attendance_sessions a
     where (a.check_in at time zone 'Asia/Kolkata')::date = v_day
       and exists (select 1 from public.user_roles ur where ur.user_id = a.member_user_id and ur.role = 'MEMBER');
    select count(*) into v_payments from public.payments p where p.status = 'SUCCESS' and (p.paid_at at time zone 'Asia/Kolkata')::date = v_day;
    if v_visits + v_payments > 0 then
      perform private.push_staff(array['OWNER']::public.app_role[], 'day', 'day_done',
        jsonb_build_object('visits', v_visits, 'payments', v_payments), '/owner/reports', '/owner/reports',
        interval '2 hours', 'day:' || v_day);
    end if;
  end if;

  perform private.push_nudges(p_now);

  delete from private.push_outbox where created_at < p_now - interval '60 days';
  delete from private.push_rank where taken_on < v_day - 60;
end;
$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- Sending
-- ---------------------------------------------------------------------------------------------------------------------

-- Is it still true at the moment of sending? Brings the protein figure up to date.
create function private.push_still_true(p_id uuid, p_now timestamptz)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  o private.push_outbox;
  v_day date := (p_now at time zone 'Asia/Kolkata')::date;
  v_time time := (p_now at time zone 'Asia/Kolkata')::time;
  v_left integer;
begin
  select * into o from private.push_outbox where id = p_id;
  if exists (select 1 from public.push_choices c where c.user_id = o.user_id and c.kind = o.kind and c.is_off)
     or not exists (select 1 from public.user_roles r where r.user_id = o.user_id and r.status = 'ACTIVE') then
    return false;
  end if;
  if o.data ? 'nudge' and (v_time < '07:00' or v_time >= '21:00') then return false; end if;
  if o.event in ('coming', 'board_close') and exists (select 1 from public.attendance_sessions a
       where a.member_user_id = o.user_id and (a.status = 'ACTIVE' or (a.check_in at time zone 'Asia/Kolkata')::date = v_day)) then
    return false;
  end if;
  if o.event = 'coming' and exists (select 1 from public.arrival_votes a where a.member_user_id = o.user_id and a.arrival_date = v_day) then
    return false;
  end if;
  if o.event = 'food' and exists (select 1 from public.nutrition_entries n
       where n.member_user_id = o.user_id and n.eaten_on = v_day and n.meal = 'BREAKFAST') then
    return false;
  end if;
  if o.event = 'protein' then
    v_left := private.push_protein_left(o.user_id, p_now);
    if v_left is null then return false; end if;
    update private.push_outbox set data = data || jsonb_build_object('left', v_left) where id = p_id;
  end if;
  if o.event in ('session_reminder', 'client_session_reminder') and not exists (select 1 from public.training_appointments a
       where a.id = (o.data ->> 'appointment')::uuid and a.status = 'SCHEDULED' and a.starts_at = (o.data ->> 'starts_at')::timestamptz) then
    return false;
  end if;
  if o.kind = 'messages' and not exists (select 1 from public.conversation_participants cp
       where cp.conversation_id = (o.data ->> 'conversation')::uuid and cp.user_id = o.user_id and cp.left_at is null
         and coalesce(cp.last_read_at, '-infinity') < o.created_at) then
    return false;
  end if;
  if o.event = 'device_offline' and not exists (select 1 from public.devices d
       where d.id = (o.data ->> 'device')::uuid and d.status = 'ACTIVE' and d.last_heartbeat_at < p_now - interval '15 minutes') then
    return false;
  end if;
  return true;
end;
$$;

-- Takes what is due. SKIP LOCKED and the two-minute claim keep two runs from taking the same row.
create function private.push_claim_at(p_limit integer, p_now timestamptz)
returns table (id uuid, event text, data jsonb, path text, tag text, seq integer, ttl integer, devices jsonb)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare r private.push_outbox; v_devices jsonb;
begin
  update private.push_outbox o set dropped_at = p_now
   where o.sent_at is null and o.dropped_at is null and (o.claimed_until is null or o.claimed_until < p_now)
     and (o.expires_at <= p_now or o.attempts >= 5);

  for r in
    select * from private.push_outbox o
     where o.sent_at is null and o.dropped_at is null and o.due_at <= p_now and (o.claimed_until is null or o.claimed_until < p_now)
     order by o.due_at limit greatest(1, least(coalesce(p_limit, 50), 100))
     for update skip locked
  loop
    select jsonb_agg(jsonb_build_object('id', d.id, 'subscription', d.push_token::jsonb)) into v_devices
      from public.user_devices d where d.user_id = r.user_id and d.is_active;
    if v_devices is null or not private.push_still_true(r.id, p_now) then
      update private.push_outbox o set dropped_at = p_now where o.id = r.id;
      continue;
    end if;
    update private.push_outbox o set claimed_until = p_now + interval '2 minutes', attempts = o.attempts + 1 where o.id = r.id;
    return query
      select o.id, o.event, o.data, o.path, o.tag,
             (select count(*)::int from private.push_outbox s where s.user_id = o.user_id and s.kind = o.kind and s.sent_at is not null),
             greatest(60, extract(epoch from o.expires_at - p_now))::int,
             v_devices
        from private.push_outbox o where o.id = r.id;
  end loop;
end;
$$;

create function public.push_claim(p_limit integer default 50)
returns table (id uuid, event text, data jsonb, path text, tag text, seq integer, ttl integer, devices jsonb)
language sql security definer set search_path = '' as $$
  select * from private.push_claim_at(p_limit, now());
$$;

-- p_gone: phones the push service says no longer exist. Not sent: try again later, each wait longer.
create function public.push_done(p_id uuid, p_sent boolean, p_gone uuid[] default '{}')
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.user_devices d set is_active = false where d.id = any (coalesce(p_gone, '{}'));
  update private.push_outbox o
     set sent_at = case when p_sent then now() end,
         claimed_until = null,
         due_at = case when p_sent then o.due_at else now() + make_interval(mins => o.attempts * o.attempts) end,
         dropped_at = case when not p_sent and o.attempts >= 5 then now() end
   where o.id = p_id and o.sent_at is null;
end;
$$;

-- Wakes the sender, and only when something is due.
create function private.push_kick()
returns void language plpgsql security definer set search_path = '' as $$
declare v_secret text;
begin
  if not exists (select 1 from private.push_outbox o
                  where o.sent_at is null and o.dropped_at is null and o.due_at <= now()
                    and (o.claimed_until is null or o.claimed_until < now())) then
    return;
  end if;
  select s.decrypted_secret into v_secret from vault.decrypted_secrets s where s.name = 'push_send_secret';
  if v_secret is null then return; end if;
  perform net.http_post(
    url := 'https://lwefplxpreykiqqrttul.supabase.co/functions/v1/send-push',
    headers := jsonb_build_object('content-type', 'application/json', 'x-push-secret', v_secret),
    body := '{}'::jsonb,
    timeout_milliseconds := 30000);
end;
$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- Who may call what
-- ---------------------------------------------------------------------------------------------------------------------

revoke all on function
  private.push_paused(uuid, text),
  private.push_add(uuid, text, text, jsonb, text, interval, text, text, boolean, timestamptz),
  private.push_staff(public.app_role[], text, text, jsonb, text, text, interval, text, boolean),
  private.push_from_notification(), private.push_from_session(), private.push_from_client(), private.push_from_message(),
  private.push_from_complaint(), private.push_from_signup(), private.push_from_equipment(),
  private.protein_target_for(numeric, numeric, text[], integer), private.push_protein_left(uuid, timestamptz),
  private.push_diet(uuid), private.push_open_day(date), private.push_nudge(uuid, text, timestamptz), private.push_nudges(timestamptz),
  private.push_schedule(timestamptz), private.push_still_true(uuid, timestamptz), private.push_claim_at(integer, timestamptz),
  private.push_kick()
  from public, anon, authenticated;

revoke all on function public.push_save(jsonb), public.push_remove(text), public.push_state(text), public.push_tapped(uuid),
  public.push_claim(integer), public.push_done(uuid, boolean, uuid[]) from public, anon, authenticated;
grant execute on function public.push_save(jsonb), public.push_remove(text), public.push_state(text), public.push_tapped(uuid)
  to authenticated;
grant execute on function public.push_claim(integer), public.push_done(uuid, boolean, uuid[]) to service_role;

select cron.schedule('push-send', '* * * * *', 'select private.push_kick()');
select cron.schedule('push-schedule', '*/5 * * * *', 'select private.push_schedule()');
