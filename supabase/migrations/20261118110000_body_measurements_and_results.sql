-- Body measurements, a member's choice to share their transformation, and factual trainer results for newcomers.
-- Additive: one table, one profiles column, three RPCs. Dates are Indian dates (Asia/Kolkata).

alter table public.profiles add column if not exists share_transformation boolean not null default false;

create table public.body_measurements (
  id uuid primary key default gen_random_uuid(),
  member_user_id uuid not null references auth.users(id) on delete cascade,
  measured_on date not null default ((now() at time zone 'Asia/Kolkata')::date),
  weight_kg numeric(5,1) check (weight_kg between 20 and 300),
  bicep_cm numeric(4,1) check (bicep_cm between 10 and 80),
  leg_cm numeric(4,1) check (leg_cm between 20 and 120),
  mid_abs_cm numeric(4,1) check (mid_abs_cm between 40 and 250),
  waist_cm numeric(4,1) check (waist_cm between 40 and 250),
  chest_cm numeric(4,1) check (chest_cm between 50 and 250),
  recorded_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  constraint body_measurements_some_value check (num_nonnulls(weight_kg, bicep_cm, leg_cm, mid_abs_cm, waist_cm, chest_cm) > 0)
);
create index body_measurements_member_idx on public.body_measurements (member_user_id, measured_on);

alter table public.body_measurements enable row level security;
create policy body_measurements_read on public.body_measurements for select to authenticated
  using (
    member_user_id = (select auth.uid())
    or private.is_assigned_trainer(member_user_id)
    or private.has_any_role(array['OWNER', 'RECEPTIONIST']::public.app_role[])
  );
grant select on public.body_measurements to authenticated;
-- No insert/update/delete grants: writes go through log_measurement.

-- p_member_id null = the caller logs their own. A member may log weight once per Mon-Sun week and the tape
-- measurements once per calendar month. An assigned trainer may log for their client any time.
create or replace function public.log_measurement(
  p_member_id uuid default null,
  p_weight_kg numeric default null,
  p_bicep_cm numeric default null,
  p_leg_cm numeric default null,
  p_mid_abs_cm numeric default null,
  p_waist_cm numeric default null,
  p_chest_cm numeric default null
)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_member uuid := coalesce(p_member_id, (select auth.uid()));
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
  v_tape boolean := num_nonnulls(p_bicep_cm, p_leg_cm, p_mid_abs_cm, p_waist_cm, p_chest_cm) > 0;
  v_id uuid;
begin
  if v_actor is null then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  if num_nonnulls(p_weight_kg, p_bicep_cm, p_leg_cm, p_mid_abs_cm, p_waist_cm, p_chest_cm) = 0 then
    raise exception 'Enter at least one number' using errcode = '22023';
  end if;

  if v_member = v_actor then
    if not private.has_any_role(array['MEMBER']::public.app_role[]) then
      raise exception 'Not authorized' using errcode = '42501';
    end if;
    if p_weight_kg is not null and exists (
      select 1 from public.body_measurements b
      where b.member_user_id = v_member and b.recorded_by = v_member and b.weight_kg is not null
        and b.measured_on >= date_trunc('week', v_today)::date
    ) then
      raise exception 'You already added your weight this week. Try again on Monday.' using errcode = 'P0001';
    end if;
    if v_tape and exists (
      select 1 from public.body_measurements b
      where b.member_user_id = v_member and b.recorded_by = v_member
        and num_nonnulls(b.bicep_cm, b.leg_cm, b.mid_abs_cm, b.waist_cm, b.chest_cm) > 0
        and b.measured_on >= date_trunc('month', v_today)::date
    ) then
      raise exception 'You already added your measurements this month. Try again next month.' using errcode = 'P0001';
    end if;
  elsif not (private.has_any_role(array['TRAINER']::public.app_role[]) and private.is_assigned_trainer(v_member)) then
    raise exception 'This is not your client' using errcode = '42501';
  end if;

  insert into public.body_measurements (member_user_id, measured_on, weight_kg, bicep_cm, leg_cm, mid_abs_cm, waist_cm, chest_cm, recorded_by)
  values (v_member, v_today, p_weight_kg, p_bicep_cm, p_leg_cm, p_mid_abs_cm, p_waist_cm, p_chest_cm, v_actor)
  returning id into v_id;
  insert into public.audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
  values (v_actor, 'measurement_logged', 'body_measurements', v_id, jsonb_build_object('member', v_member));
  return v_id;
end;
$$;

revoke all on function public.log_measurement(uuid, numeric, numeric, numeric, numeric, numeric, numeric) from public, anon;
grant execute on function public.log_measurement(uuid, numeric, numeric, numeric, numeric, numeric, numeric) to authenticated;

create or replace function public.set_share_transformation(p_on boolean)
returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
begin
  if p_on is null or not private.has_any_role(array['MEMBER']::public.app_role[]) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  update public.profiles set share_transformation = p_on, updated_at = now() where id = v_actor;
  insert into public.audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
  values (v_actor, 'share_transformation_set', 'profiles', v_actor, jsonb_build_object('on', p_on));
  return p_on;
end;
$$;

revoke all on function public.set_share_transformation(boolean) from public, anon;
grant execute on function public.set_share_transformation(boolean) to authenticated;

-- Public: per client of a public trainer with two weight readings at least 28 days apart (inside the link's dates),
-- the weeks tracked and rounded changes. The label is "First L." only when the member chose to share; otherwise
-- "Member N". No dates, no ids.
create or replace function public.trainer_results(p_public_id uuid)
returns table (label text, weeks int, weight_change numeric, waist_change numeric, chest_change numeric, bicep_change numeric)
language sql stable security definer set search_path = ''
as $$
  with tr as (
    select tp.user_id from public.trainer_profiles tp
    where tp.public_id = p_public_id and tp.is_public
      and exists (select 1 from public.trainer_public_directory d where d.public_id = tp.public_id)
  ),
  links as (
    select distinct on (tc.member_user_id) tc.member_user_id, tc.started_on, coalesce(tc.ended_on, (now() at time zone 'Asia/Kolkata')::date) as until
    from public.trainer_clients tc join tr on tr.user_id = tc.trainer_user_id
    where tc.status in ('ACTIVE', 'COMPLETED')
    order by tc.member_user_id, tc.started_on desc
  ),
  m as (
    select l.member_user_id, b.measured_on, b.created_at, b.weight_kg, b.waist_cm, b.chest_cm, b.bicep_cm
    from links l join public.body_measurements b on b.member_user_id = l.member_user_id
      and b.measured_on between l.started_on and l.until
  ),
  per as (
    select m.member_user_id,
      (array_agg(m.weight_kg order by m.measured_on, m.created_at) filter (where m.weight_kg is not null))[1] as w0,
      (array_agg(m.weight_kg order by m.measured_on desc, m.created_at desc) filter (where m.weight_kg is not null))[1] as w1,
      min(m.measured_on) filter (where m.weight_kg is not null) as d0,
      max(m.measured_on) filter (where m.weight_kg is not null) as d1,
      (array_agg(m.waist_cm order by m.measured_on, m.created_at) filter (where m.waist_cm is not null))[1] as wa0,
      (array_agg(m.waist_cm order by m.measured_on desc, m.created_at desc) filter (where m.waist_cm is not null))[1] as wa1,
      count(distinct m.measured_on) filter (where m.waist_cm is not null) as wan,
      (array_agg(m.chest_cm order by m.measured_on, m.created_at) filter (where m.chest_cm is not null))[1] as c0,
      (array_agg(m.chest_cm order by m.measured_on desc, m.created_at desc) filter (where m.chest_cm is not null))[1] as c1,
      count(distinct m.measured_on) filter (where m.chest_cm is not null) as cn,
      (array_agg(m.bicep_cm order by m.measured_on, m.created_at) filter (where m.bicep_cm is not null))[1] as b0,
      (array_agg(m.bicep_cm order by m.measured_on desc, m.created_at desc) filter (where m.bicep_cm is not null))[1] as b1,
      count(distinct m.measured_on) filter (where m.bicep_cm is not null) as bn
    from m group by m.member_user_id
  ),
  ok as (
    select per.*, p.full_name, p.share_transformation,
      row_number() over (order by per.d1 - per.d0 desc, per.member_user_id) as n
    from per join public.profiles p on p.id = per.member_user_id
    where per.d1 - per.d0 >= 28
  )
  select
    case
      when ok.share_transformation and nullif(trim(ok.full_name), '') is not null then
        split_part(trim(ok.full_name), ' ', 1)
        || case when position(' ' in trim(ok.full_name)) > 0
             then ' ' || upper(left(regexp_replace(trim(ok.full_name), '^.*\s', ''), 1)) || '.' else '' end
      else 'Member ' || ok.n
    end,
    ((ok.d1 - ok.d0) / 7)::int,
    round(ok.w1 - ok.w0, 1),
    case when ok.wan >= 2 then round(ok.wa1 - ok.wa0) end,
    case when ok.cn >= 2 then round(ok.c1 - ok.c0) end,
    case when ok.bn >= 2 then round(ok.b1 - ok.b0) end
  from ok
  order by ok.n;
$$;

revoke all on function public.trainer_results(uuid) from public;
grant execute on function public.trainer_results(uuid) to anon, authenticated;
