-- Owner operations: dashboard counts, birthdays, and "action taken" + satisfaction rating on complaints.
-- Additive only. No existing table, function or policy is replaced.

-- ---------- Complaints: action taken and the complainant's rating ----------
alter table public.complaints
  add column if not exists action_taken text,
  add column if not exists action_taken_at timestamptz,
  add column if not exists action_taken_by uuid references auth.users(id),
  add column if not exists satisfaction_rating smallint,
  add column if not exists satisfaction_note text,
  add column if not exists rated_at timestamptz;

alter table public.complaints
  add constraint complaints_satisfaction_rating_range check (satisfaction_rating between 1 and 5),
  add constraint complaints_action_taken_length check (char_length(action_taken) <= 2000),
  add constraint complaints_satisfaction_note_length check (char_length(satisfaction_note) <= 1000);

-- The owner writes what was done. A new action clears any earlier rating, so the member rates the latest action.
create function public.set_complaint_action(p_complaint_id uuid, p_action text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_author uuid;
  v_action text := nullif(btrim(p_action), '');
begin
  if not private.has_any_role(array['OWNER']::public.app_role[]) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  if v_action is null then
    raise exception 'Write what was done' using errcode = '22023';
  end if;
  if char_length(v_action) > 2000 then
    raise exception 'Too long (2000 letters at most)' using errcode = '22023';
  end if;

  select created_by into v_author from public.complaints where id = p_complaint_id for update;
  if not found then
    raise exception 'Complaint not found' using errcode = 'P0002';
  end if;

  update public.complaints
     set action_taken = v_action,
         action_taken_at = now(),
         action_taken_by = v_actor,
         satisfaction_rating = null,
         satisfaction_note = null,
         rated_at = null,
         updated_at = now()
   where id = p_complaint_id;

  insert into public.audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
  values (v_actor, 'complaint_action_set', 'complaints', p_complaint_id, jsonb_build_object('length', char_length(v_action)));

  insert into public.notifications (user_id, notification_type, title, body, data)
  values (v_author, 'complaint_action', 'Action taken on your complaint', 'Open it to see what was done and rate it.',
          jsonb_build_object('complaint_id', p_complaint_id));
end;
$$;

-- Only the person who wrote the complaint can rate, and only after an action is written.
create function public.rate_complaint_action(p_complaint_id uuid, p_rating integer, p_note text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_author uuid;
  v_action text;
  v_title text;
  v_note text := nullif(btrim(p_note), '');
begin
  if v_actor is null then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  if p_rating is null or p_rating not between 1 and 5 then
    raise exception 'Rating must be 1 to 5' using errcode = '22023';
  end if;
  if char_length(v_note) > 1000 then
    raise exception 'Note too long (1000 letters at most)' using errcode = '22023';
  end if;

  select created_by, action_taken, title into v_author, v_action, v_title from public.complaints where id = p_complaint_id for update;
  if not found or v_author <> v_actor then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  if v_action is null then
    raise exception 'No action to rate yet' using errcode = '22023';
  end if;

  update public.complaints
     set satisfaction_rating = p_rating, satisfaction_note = v_note, rated_at = now(), updated_at = now()
   where id = p_complaint_id;

  insert into public.audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
  values (v_actor, 'complaint_action_rated', 'complaints', p_complaint_id, jsonb_build_object('rating', p_rating));

  insert into public.notifications (user_id, notification_type, title, body, data)
  select ur.user_id, 'complaint_rated', 'Complaint rated ' || p_rating || ' of 5', v_title,
         jsonb_build_object('complaint_id', p_complaint_id)
  from public.user_roles ur
  where ur.role = 'OWNER' and ur.status = 'ACTIVE';
end;
$$;

-- ---------- Dashboard reads (staff only, counts or names with no location data) ----------

-- Member visits on one Indian day. A count only: never who.
create function public.staff_daily_attendance(p_day date)
returns table (visits integer, members integer)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.has_any_role(array['OWNER', 'RECEPTIONIST']::public.app_role[]) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  return query
  select count(*)::integer, count(distinct a.member_user_id)::integer
  from public.attendance_sessions a
  where (a.check_in at time zone 'Asia/Kolkata')::date = p_day
    and private.person_kind(a.member_user_id) = 'MEMBER';
end;
$$;

-- One row per MEMBER role with its class and, for active ones, days left on the current plan.
--   blocked  = the MEMBER role is SUSPENDED
--   active   = has an ACTIVE or FROZEN subscription
--   expired  = otherwise, latest subscription is EXPIRED or CANCELLED
--   inactive = never had a subscription
--   waiting  = only a PENDING_PAYMENT or SCHEDULED subscription
-- days_left counts only ACTIVE plans with no later plan already lined up (end_date - IST today).
create function public.staff_member_classes()
returns table (user_id uuid, full_name text, phone text, member_class text, plan_name text, end_date date, days_left integer)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
begin
  if not private.has_any_role(array['OWNER', 'RECEPTIONIST']::public.app_role[]) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  return query
  select ur.user_id, p.full_name, p.phone,
         case
           when ur.status = 'SUSPENDED' then 'blocked'
           when cur.id is not null then 'active'
           when last.status in ('EXPIRED', 'CANCELLED') then 'expired'
           when last.id is null then 'inactive'
           else 'waiting'
         end,
         coalesce(cur.plan_name_snapshot, last.plan_name_snapshot),
         coalesce(cur.end_date, last.end_date),
         case
           when ur.status = 'ACTIVE' and cur.status = 'ACTIVE'
            and not exists (select 1 from public.subscriptions n
                             where n.member_user_id = ur.user_id and n.status in ('SCHEDULED', 'PENDING_PAYMENT') and n.start_date > cur.start_date)
           then (cur.end_date - v_today)
         end
  from public.user_roles ur
  left join public.profiles p on p.id = ur.user_id
  left join lateral (
    select s.id, s.status, s.plan_name_snapshot, s.start_date, s.end_date from public.subscriptions s
    where s.member_user_id = ur.user_id and s.status in ('ACTIVE', 'FROZEN')
    order by s.end_date desc limit 1
  ) cur on true
  left join lateral (
    select s.id, s.status, s.plan_name_snapshot, s.end_date from public.subscriptions s
    where s.member_user_id = ur.user_id
    order by s.created_at desc limit 1
  ) last on true
  where ur.role = 'MEMBER';
end;
$$;

create function public.staff_member_counts()
returns table (total integer, active integer, expired integer, inactive integer, blocked integer, waiting integer,
               ends_0_3 integer, ends_4_7 integer, ends_8_15 integer)
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::integer,
         (count(*) filter (where c.member_class = 'active'))::integer,
         (count(*) filter (where c.member_class = 'expired'))::integer,
         (count(*) filter (where c.member_class = 'inactive'))::integer,
         (count(*) filter (where c.member_class = 'blocked'))::integer,
         (count(*) filter (where c.member_class = 'waiting'))::integer,
         (count(*) filter (where c.days_left between 0 and 3))::integer,
         (count(*) filter (where c.days_left between 4 and 7))::integer,
         (count(*) filter (where c.days_left between 8 and 15))::integer
  from public.staff_member_classes() c; -- that function checks the caller's role
$$;

-- Members whose birthday is today in India (29 Feb birthdays show on 28 Feb in other years). Names and phone only.
create function public.staff_birthdays_today()
returns table (user_id uuid, full_name text, phone text, turns integer)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
  v_leap boolean := extract(day from (date_trunc('year', v_today) + interval '1 month 28 days')) = 29;
begin
  if not private.has_any_role(array['OWNER', 'RECEPTIONIST']::public.app_role[]) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  return query
  select p.id, p.full_name, p.phone, (extract(year from v_today) - extract(year from p.date_of_birth))::integer
  from public.profiles p
  join public.user_roles ur on ur.user_id = p.id and ur.role = 'MEMBER' and ur.status = 'ACTIVE'
  where p.date_of_birth is not null
    and (
      (extract(month from p.date_of_birth), extract(day from p.date_of_birth)) = (extract(month from v_today), extract(day from v_today))
      or (not v_leap and extract(month from p.date_of_birth) = 2 and extract(day from p.date_of_birth) = 29
          and extract(month from v_today) = 2 and extract(day from v_today) = 28)
    )
  order by p.full_name;
end;
$$;

revoke all on function public.set_complaint_action(uuid, text) from public, anon;
revoke all on function public.rate_complaint_action(uuid, integer, text) from public, anon;
revoke all on function public.staff_daily_attendance(date) from public, anon;
revoke all on function public.staff_member_classes() from public, anon;
revoke all on function public.staff_member_counts() from public, anon;
revoke all on function public.staff_birthdays_today() from public, anon;
grant execute on function public.set_complaint_action(uuid, text) to authenticated;
grant execute on function public.rate_complaint_action(uuid, integer, text) to authenticated;
grant execute on function public.staff_daily_attendance(date) to authenticated;
grant execute on function public.staff_member_classes() to authenticated;
grant execute on function public.staff_member_counts() to authenticated;
grant execute on function public.staff_birthdays_today() to authenticated;
