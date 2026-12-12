-- Member health profile: page 1 (profile, medical screening, lifestyle, goals) and page 2 (body composition and
-- physical tests) of the gym's paper "Member Fitness Assessment & Health Profile", plus the declaration.
-- One row per member, filled by the member at sign-up and editable afterwards.
--
-- Health data: only the member, the owner and the member's assigned trainer can read it (not reception, not other
-- trainers). Writes go through save_health_profile so each role can only change what it may.
--
-- Yes/no questions with details (medication, restrictions, surgery, injuries, pain, allergies) are one text column:
-- NULL = No, text = Yes with these details. The form makes the member answer each one.

create table public.member_health_profiles (
  user_id uuid primary key references public.profiles(id) on delete cascade,

  -- Profile
  occupation text not null check (length(btrim(occupation)) between 1 and 100),
  emergency_name text not null check (length(btrim(emergency_name)) between 1 and 100),
  emergency_phone text not null check (emergency_phone ~ '^\+91[6-9][0-9]{9}$'),
  joining_date date not null,
  trainer_preference text check (length(trainer_preference) <= 100),
  training_experience text check (training_experience in ('NONE', 'UNDER_6M', '6_12M', '1_3Y', '3Y_PLUS')),

  -- Medical history and screening
  medical_conditions text[] not null default '{}'
    check (medical_conditions <@ array['BP', 'DIABETES', 'THYROID', 'HEART', 'ASTHMA', 'OTHER']),
  medical_other text check (length(medical_other) <= 300),
  medication text check (length(medication) <= 300),
  exercise_restrictions text check (length(exercise_restrictions) <= 300),
  previous_surgery text check (length(previous_surgery) <= 300),
  injury_history text check (length(injury_history) <= 300),
  joint_pain text check (length(joint_pain) <= 300),
  allergies text check (length(allergies) <= 300),
  under_medical_supervision boolean not null,
  medical_clearance boolean not null,

  -- Lifestyle and activity
  sleep_hours numeric(3,1) not null check (sleep_hours between 0 and 24),
  sleep_quality text not null check (sleep_quality in ('GOOD', 'AVERAGE', 'POOR')),
  water_litres numeric(3,1) not null check (water_litres between 0 and 15),
  stress text not null check (stress in ('LOW', 'MODERATE', 'HIGH')),
  activity text not null check (activity in ('SEDENTARY', 'MODERATE', 'ACTIVE')),
  smoking boolean not null,
  alcohol boolean not null,
  diet text not null check (diet in ('VEG', 'NON_VEG', 'EGG', 'VEGAN', 'OTHER')),
  diet_other text check (length(diet_other) <= 100),
  sports text check (length(sports) <= 200),

  -- Fitness goals
  goals text[] not null check (
    cardinality(goals) >= 1 and goals <@ array['FAT_LOSS', 'MUSCLE_GAIN', 'RECOMP', 'STRENGTH', 'ENDURANCE', 'MOBILITY',
                                               'GENERAL', 'ATHLETIC', 'WEIGHT_GAIN']),
  target_weight_kg numeric(5,1) check (target_weight_kg between 20 and 300),
  goal_timeline text check (length(goal_timeline) <= 100),
  expectations text check (length(expectations) <= 500),

  -- Body composition (height and weight required; the rest usually measured at the gym)
  height_cm numeric(4,1) not null check (height_cm between 90 and 250),
  weight_kg numeric(5,1) not null check (weight_kg between 20 and 300),
  bmi numeric(4,1) generated always as (round(weight_kg / ((height_cm / 100) * (height_cm / 100)), 1)) stored,
  body_fat_pct numeric(4,1) check (body_fat_pct between 2 and 70),
  muscle_mass_kg numeric(5,1) check (muscle_mass_kg between 5 and 150),
  body_water_pct numeric(4,1) check (body_water_pct between 20 and 80),
  visceral_fat numeric(4,1) check (visceral_fat between 1 and 60),
  resting_pulse int check (resting_pulse between 30 and 200),
  blood_pressure text check (blood_pressure ~ '^[0-9]{2,3}/[0-9]{2,3}$'),
  waist_cm numeric(4,1) check (waist_cm between 30 and 250),
  abdomen_cm numeric(4,1) check (abdomen_cm between 30 and 250),
  hip_cm numeric(4,1) check (hip_cm between 30 and 250),
  chest_cm numeric(4,1) check (chest_cm between 30 and 250),
  shoulder_cm numeric(4,1) check (shoulder_cm between 30 and 250),
  right_arm_cm numeric(4,1) check (right_arm_cm between 10 and 80),
  left_arm_cm numeric(4,1) check (left_arm_cm between 10 and 80),
  right_thigh_cm numeric(4,1) check (right_thigh_cm between 20 and 120),
  left_thigh_cm numeric(4,1) check (left_thigh_cm between 20 and 120),
  right_calf_cm numeric(4,1) check (right_calf_cm between 15 and 80),
  left_calf_cm numeric(4,1) check (left_calf_cm between 15 and 80),

  -- Physical fitness assessment (done at the gym by the owner or trainer)
  test_cardio text check (length(test_cardio) <= 300),
  test_pushup text check (length(test_pushup) <= 300),
  test_plank text check (length(test_plank) <= 300),
  test_squat text check (length(test_squat) <= 300),
  test_flexibility text check (length(test_flexibility) <= 300),
  test_mobility text check (length(test_mobility) <= 300),
  test_balance text check (length(test_balance) <= 300),

  -- Declaration and consent
  consent_at timestamptz not null,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles(id) on delete set null
);

alter table public.member_health_profiles enable row level security;

create policy member_health_profiles_read on public.member_health_profiles
  for select to authenticated
  using (
    user_id = (select auth.uid())
    or private.is_assigned_trainer(user_id)
    or private.has_any_role(array['OWNER'::public.app_role])
  );
-- No insert/update/delete policies: writes only through the functions below.

revoke all on public.member_health_profiles from anon;
grant select on public.member_health_profiles to authenticated;

-- Columns the member does not change: the gym's physical tests.
create function private.health_staff_only_keys() returns text[] language sql immutable set search_path = '' as $$
  select array['test_cardio', 'test_pushup', 'test_plank', 'test_squat', 'test_flexibility', 'test_mobility', 'test_balance']
$$;

-- Insert or update one member's row from a JSON object of column values. Keys not given keep their value; keys given
-- as null clear the value. Generated and bookkeeping columns are ignored. Column checks do the validation.
create function private.upsert_health_profile(p_member uuid, p_data jsonb, p_actor uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_old jsonb;
  v_merged jsonb;
  v_cols text;
begin
  select to_jsonb(h) into v_old from public.member_health_profiles h where h.user_id = p_member;
  v_merged := coalesce(v_old, '{}'::jsonb)
    || (p_data - array['user_id', 'bmi', 'created_at', 'updated_at', 'updated_by'])
    || jsonb_build_object('user_id', p_member, 'updated_at', now(), 'updated_by', p_actor,
                          'created_at', coalesce(v_old ->> 'created_at', now()::text));
  -- Every stored column except the generated BMI.
  select string_agg(quote_ident(column_name), ', ' order by ordinal_position) into v_cols
  from information_schema.columns
  where table_schema = 'public' and table_name = 'member_health_profiles' and is_generated = 'NEVER';
  execute format(
    'insert into public.member_health_profiles (%1$s) select %1$s from jsonb_populate_record(null::public.member_health_profiles, $1)
     on conflict (user_id) do update set (%1$s) = (select %1$s from jsonb_populate_record(null::public.member_health_profiles, $1))',
    v_cols) using v_merged;
end;
$$;
revoke all on function private.upsert_health_profile(uuid, jsonb, uuid) from public, anon, authenticated;

-- Save the health profile. p_member null = the signed-in member's own. The owner and the member's assigned trainer
-- may save any field; a member may not change the gym's physical tests. A first save needs the declaration
-- (consent_at is set to now when p_consent is true).
create function public.save_health_profile(p_data jsonb, p_member uuid default null, p_consent boolean default false)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := (select auth.uid());
  v_member uuid := coalesce(p_member, v_actor);
  v_data jsonb := coalesce(p_data, '{}'::jsonb) - 'consent_at';
begin
  if v_actor is null then raise exception 'not signed in' using errcode = '42501'; end if;
  if jsonb_typeof(v_data) <> 'object' then raise exception 'bad data' using errcode = '22023'; end if;

  if v_member = v_actor then
    if not private.has_any_role(array['MEMBER'::public.app_role]) then
      raise exception 'not a member' using errcode = '42501';
    end if;
    v_data := v_data - private.health_staff_only_keys();
  elsif not (private.has_any_role(array['OWNER'::public.app_role]) or private.is_assigned_trainer(v_member)) then
    raise exception 'not allowed' using errcode = '42501';
  end if;

  if p_consent then v_data := v_data || jsonb_build_object('consent_at', now()); end if;
  perform private.upsert_health_profile(v_member, v_data, v_actor);
end;
$$;
revoke all on function public.save_health_profile(jsonb, uuid, boolean) from public, anon;
grant execute on function public.save_health_profile(jsonb, uuid, boolean) to authenticated;

-- On approval (auth_user_id set), copy the sign-up answers (form_data.health) into the new member's health profile.
-- The physical tests are never taken from the form. A failure is only a warning, so it never breaks provisioning;
-- the member then sees an empty health profile to fill in.
create function private.copy_registration_health()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_health jsonb := new.form_data -> 'health';
begin
  if new.registration_type <> 'MEMBER' or v_health is null or jsonb_typeof(v_health) <> 'object' then return new; end if;
  begin
    if not exists (select 1 from public.member_health_profiles where user_id = new.auth_user_id) then
      perform private.upsert_health_profile(
        new.auth_user_id,
        -- No declaration ticked: consent_at stays null and the not-null check refuses the row.
        (v_health - private.health_staff_only_keys())
          || jsonb_build_object('consent_at', case when v_health ->> 'consent' = 'true' then new.submitted_at end),
        new.auth_user_id
      );
    end if;
  exception when others then
    raise warning 'copy registration health failed for request %: %', new.id, sqlerrm;
  end;
  return new;
end;
$$;
revoke all on function private.copy_registration_health() from public, anon, authenticated;
create trigger copy_registration_health_after_link
  after update of auth_user_id on public.registration_requests
  for each row when (new.auth_user_id is not null and old.auth_user_id is distinct from new.auth_user_id)
  execute function private.copy_registration_health();
