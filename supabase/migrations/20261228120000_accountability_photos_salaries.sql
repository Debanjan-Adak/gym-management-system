-- Accountability, photos, salaries. NOT YET APPLIED. Each section has its own "Undo"; "Could break" says what to watch.
-- The live (older) app uses the same database: new parameters have defaults, new columns are nullable.
-- Order: apply this first, then deploy staff-set-password, registration-decision, staff-account-create, send-feedback.
-- Undo sections in reverse order (10 first): later sections use columns and tables from earlier ones.

-- 1. Passwords ----------------------------------------------------------------------------------------------------
-- A temporary password is "temporary" while the account's hash is still the one staff set.
-- Could break: nothing; the trigger can never fail a password update.
-- Undo:  drop trigger on_auth_user_password_changed on auth.users;
--        drop function private.on_password_changed(), public.note_staff_password_reset(uuid, uuid, text),
--          public.my_password_is_temporary(), public.old_password_hint(text, text);
--        drop table private.password_resets;
create table private.password_resets (
  user_id uuid primary key references auth.users(id) on delete cascade,
  old_hash text,
  temp_hash text,
  by_role text not null check (by_role in ('OWNER', 'RECEPTIONIST')),
  reset_at timestamptz not null default now(),
  failed_tries integer not null default 0,
  tries_from timestamptz
);
alter table private.password_resets enable row level security;
revoke all on private.password_resets from public, anon, authenticated, service_role;

-- Called by staff-set-password and staff-account-create just BEFORE they set the password.
create function public.note_staff_password_reset(p_target uuid, p_actor uuid, p_role text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  insert into private.password_resets (user_id, old_hash, by_role)
  select u.id, nullif(u.encrypted_password, ''), p_role from auth.users u where u.id = p_target
  on conflict (user_id) do update
    set old_hash = excluded.old_hash, temp_hash = null, by_role = excluded.by_role, reset_at = now(),
        failed_tries = 0, tries_from = null;
  if not found then
    raise exception 'No such person' using errcode = 'P0002';
  end if;
  insert into public.audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
  values (p_actor, 'PASSWORD_TEMP_SET', 'auth_user', p_target, jsonb_build_object('by_role', p_role));
end;
$$;
revoke all on function public.note_staff_password_reset(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.note_staff_password_reset(uuid, uuid, text) to service_role;

-- The first change within a minute of a staff reset is the temporary password itself; any later one is the person's own.
create function private.on_password_changed()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  begin
    update private.password_resets set temp_hash = new.encrypted_password
     where user_id = new.id and temp_hash is null and reset_at > now() - interval '1 minute';
    if not found then
      if coalesce(old.encrypted_password, '') <> '' then
        insert into public.audit_logs (actor_user_id, action, entity_type, entity_id)
        values (new.id, 'own_password_changed', 'auth_user', new.id);
      end if;
      delete from private.password_resets where user_id = new.id;
    end if;
  exception when others then
    raise warning 'password change bookkeeping failed for %: %', new.id, sqlerrm;
  end;
  return new;
end;
$$;
revoke all on function private.on_password_changed() from public, anon, authenticated;

create trigger on_auth_user_password_changed
  after update of encrypted_password on auth.users
  for each row when (old.encrypted_password is distinct from new.encrypted_password)
  execute function private.on_password_changed();

create function public.my_password_is_temporary()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.password_resets r join auth.users u on u.id = r.user_id
                  where r.user_id = (select auth.uid()) and r.temp_hash = u.encrypted_password);
$$;
revoke all on function public.my_password_is_temporary() from public, anon;
grant execute on function public.my_password_is_temporary() to authenticated;

-- Anyone may call this, so: one bcrypt compare on every path, the same null for every "no", 5 wrong tries an hour.
create function public.old_password_hint(p_email text, p_password text)
returns text language plpgsql volatile security definer set search_path = '' as $$
declare
  v record;
  v_match boolean;
  v_fresh boolean;
begin
  if p_email is null or p_password is null or char_length(p_password) > 200 then
    return null;
  end if;
  select r.user_id, r.old_hash, r.by_role, r.failed_tries, r.tries_from into v
    from auth.users u join private.password_resets r on r.user_id = u.id
   where u.email = lower(btrim(p_email))
     and r.temp_hash = u.encrypted_password
     and r.old_hash is distinct from u.encrypted_password
     and r.reset_at > now() - interval '30 days'
     for update of r;
  -- The fixed salt stands in when there is nothing to compare, so the time taken says nothing about the account.
  v_match := coalesce(extensions.crypt(p_password, coalesce(v.old_hash, '$2a$10$C6UzMDM.H6dfI/f/IKcEeO')) = v.old_hash, false);
  if v.user_id is null then
    return null;
  end if;
  v_fresh := v.tries_from is null or v.tries_from <= now() - interval '1 hour';
  if not v_fresh and v.failed_tries >= 5 then
    return null;
  end if;
  if v_match then
    return v.by_role;
  end if;
  update private.password_resets
     set failed_tries = case when v_fresh then 1 else failed_tries + 1 end,
         tries_from = case when v_fresh then now() else tries_from end
   where user_id = v.user_id;
  return null;
end;
$$;
revoke all on function public.old_password_hint(text, text) from public;
grant execute on function public.old_password_hint(text, text) to anon, authenticated;

-- 2. Photos -------------------------------------------------------------------------------------------------------
-- A photo taken at approval sits under the request id and is copied to the profile when the account is made, so
-- "unchanged" paths must be accepted whatever folder they are in.
-- Also closes a hole: a member could write profiles.avatar_path directly, past "set at the front desk".
-- Could break: a client that updates profiles.avatar_path directly (this app uses set_my_details).
-- Undo:  grant update (avatar_path) on public.profiles to authenticated;
--        drop function public.staff_set_member_photo(uuid, text);
--        run the old copy_registration_details, set_my_details, staff_set_member_details (bodies without v_current
--        and without photo_path); alter table public.registration_requests drop column photo_path;
alter table public.registration_requests add column photo_path text;
alter table public.registration_requests add constraint registration_photo_path_check check (
  photo_path is null or (left(photo_path, 45) = 'members/' || id::text || '/'
    and position('..' in photo_path) = 0 and char_length(photo_path) <= 200));

revoke update (avatar_path) on public.profiles from authenticated;

create or replace function private.copy_registration_details()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_dob_text text := new.form_data ->> 'date_of_birth';
  v_dob date;
begin
  begin
    if v_dob_text ~ '^\d{4}-\d{2}-\d{2}$' then
      v_dob := v_dob_text::date;
      if v_dob <= date '1900-01-01' or v_dob > current_date then v_dob := null; end if;
    end if;
    update public.profiles
    set date_of_birth = coalesce(date_of_birth, v_dob),
        phone = coalesce(phone, nullif(btrim(new.phone), '')),
        avatar_path = coalesce(nullif(avatar_path, ''), new.photo_path)
    where id = new.auth_user_id;
  exception when others then
    raise warning 'copy registration details failed for request %: %', new.id, sqlerrm;
  end;
  return new;
end;
$$;

create or replace function public.set_my_details(p_date_of_birth date, p_avatar_path text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := (select auth.uid());
  v_path text := nullif(btrim(coalesce(p_avatar_path, '')), '');
  v_current text;
begin
  if v_actor is null or not private.has_any_role(array['OWNER','RECEPTIONIST','TRAINER','MEMBER']::public.app_role[]) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  if p_date_of_birth is not null and (p_date_of_birth <= date '1900-01-01' or p_date_of_birth > current_date) then
    raise exception 'Enter a real date of birth' using errcode = '22023';
  end if;
  select p.avatar_path into v_current from public.profiles p where p.id = v_actor;
  if v_path is distinct from v_current and v_path is not null
     and (left(v_path, 45) <> 'members/' || v_actor::text || '/' or v_path like '%..%' or char_length(v_path) > 200) then
    raise exception 'Photo path is not valid' using errcode = '22023';
  end if;
  if private.has_any_role(array['MEMBER']::public.app_role[])
     and not private.has_any_role(array['OWNER','RECEPTIONIST']::public.app_role[])
     and v_path is distinct from v_current then
    raise exception 'Photo is set at the front desk' using errcode = '42501';
  end if;
  update public.profiles set date_of_birth = p_date_of_birth, avatar_path = v_path where id = v_actor;
  insert into public.audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
  values (v_actor, 'own_details_updated', 'profiles', v_actor, jsonb_build_object('photo', v_path is not null));
end;
$$;

create or replace function public.staff_set_member_details(p_member uuid, p_full_name text, p_date_of_birth date,
  p_avatar_path text, p_phone text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := (select auth.uid());
  v_path text := nullif(btrim(coalesce(p_avatar_path, '')), '');
  v_phone text := nullif(btrim(coalesce(p_phone, '')), '');
  v_current text;
begin
  if not private.has_any_role(array['OWNER','RECEPTIONIST']::public.app_role[]) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  if not exists (select 1 from public.user_roles ur where ur.user_id = p_member and ur.role = 'MEMBER') then
    raise exception 'Member not found' using errcode = '22023';
  end if;
  if p_full_name is null or char_length(btrim(p_full_name)) not between 1 and 100 then
    raise exception 'Enter a name' using errcode = '22023';
  end if;
  if p_date_of_birth is not null and (p_date_of_birth <= date '1900-01-01' or p_date_of_birth > current_date) then
    raise exception 'Enter a real date of birth' using errcode = '22023';
  end if;
  select p.avatar_path into v_current from public.profiles p where p.id = p_member;
  if v_path is distinct from v_current and v_path is not null
     and (left(v_path, 45) <> 'members/' || p_member::text || '/' or v_path like '%..%' or char_length(v_path) > 200) then
    raise exception 'Photo path is not valid' using errcode = '22023';
  end if;
  if v_phone is not null and v_phone !~ '^\+91[6-9][0-9]{9}$' then
    raise exception 'Enter a 10-digit mobile number' using errcode = '22023';
  end if;
  update public.profiles
  set full_name = btrim(p_full_name), date_of_birth = p_date_of_birth, avatar_path = v_path,
      phone = coalesce(v_phone, phone)
  where id = p_member;
  insert into public.audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
  values (v_actor, 'member_details_updated', 'profiles', p_member,
          jsonb_build_object('phone_changed', v_phone is not null, 'photo', v_path is not null));
end;
$$;

create function public.staff_set_member_photo(p_member uuid, p_path text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_path text := nullif(btrim(coalesce(p_path, '')), '');
begin
  if not private.has_any_role(array['OWNER','RECEPTIONIST']::public.app_role[]) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  if not exists (select 1 from public.user_roles ur where ur.user_id = p_member and ur.role = 'MEMBER') then
    raise exception 'Member not found' using errcode = '22023';
  end if;
  if v_path is not null and (left(v_path, 45) <> 'members/' || p_member::text || '/' or v_path like '%..%' or char_length(v_path) > 200) then
    raise exception 'Photo path is not valid' using errcode = '22023';
  end if;
  update public.profiles set avatar_path = v_path where id = p_member;
  insert into public.audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
  values ((select auth.uid()), 'member_photo_updated', 'profiles', p_member, jsonb_build_object('photo', v_path is not null));
end;
$$;
revoke all on function public.staff_set_member_photo(uuid, text) from public, anon;
grant execute on function public.staff_set_member_photo(uuid, text) to authenticated;

-- 3. Gender is fixed once saved; only the owner corrects it ------------------------------------------------------
-- The gender value is never written to the log.
-- Could break: the older app shows an error if a person picks a different gender (intended).
-- Undo:  drop function public.owner_set_member_gender(uuid, text);
--        create or replace set_my_gender_address and staff_set_member_gender_address without the v_saved lines.
create or replace function public.set_my_gender_address(p_gender text, p_address text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := (select auth.uid());
  v_gender text := private.clean_gender(p_gender);
  v_address text := nullif(btrim(coalesce(p_address, '')), '');
  v_saved text;
begin
  if v_actor is null or not private.has_any_role(array['OWNER','RECEPTIONIST','TRAINER','MEMBER']::public.app_role[]) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  if v_gender is not null and v_gender not in ('MALE', 'FEMALE', 'OTHER') then
    raise exception 'Pick a gender' using errcode = '22023';
  end if;
  if char_length(v_address) > 300 then
    raise exception 'Address is too long' using errcode = '22023';
  end if;
  select p.gender into v_saved from public.profiles p where p.id = v_actor for update;
  if v_saved is not null then
    if v_gender <> v_saved then
      raise exception 'Gender cannot be changed. Ask the owner.' using errcode = '42501';
    end if;
    v_gender := v_saved;
  end if;
  update public.profiles set gender = v_gender, address = v_address where id = v_actor;
  insert into public.audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
  values (v_actor, 'own_gender_address_updated', 'profiles', v_actor, '{}'::jsonb);
end;
$$;

create or replace function public.staff_set_member_gender_address(p_member uuid, p_gender text, p_address text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := (select auth.uid());
  v_gender text := private.clean_gender(p_gender);
  v_address text := nullif(btrim(coalesce(p_address, '')), '');
  v_saved text;
begin
  if not private.has_any_role(array['OWNER','RECEPTIONIST']::public.app_role[]) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  if not exists (select 1 from public.user_roles ur where ur.user_id = p_member and ur.role = 'MEMBER') then
    raise exception 'Member not found' using errcode = '22023';
  end if;
  if v_gender is not null and v_gender not in ('MALE', 'FEMALE', 'OTHER') then
    raise exception 'Pick a gender' using errcode = '22023';
  end if;
  if char_length(v_address) > 300 then
    raise exception 'Address is too long' using errcode = '22023';
  end if;
  select p.gender into v_saved from public.profiles p where p.id = p_member for update;
  if v_saved is not null and not private.has_any_role(array['OWNER']::public.app_role[]) then
    if v_gender <> v_saved then
      raise exception 'Only the owner can change gender' using errcode = '42501';
    end if;
    v_gender := v_saved;
  end if;
  update public.profiles set gender = v_gender, address = v_address where id = p_member;
  insert into public.audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
  values (v_actor, 'member_gender_address_updated', 'profiles', p_member, '{}'::jsonb);
end;
$$;

create function public.owner_set_member_gender(p_user uuid, p_gender text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_gender text := private.clean_gender(p_gender);
begin
  if not private.has_any_role(array['OWNER']::public.app_role[]) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  if v_gender is not null and v_gender not in ('MALE', 'FEMALE', 'OTHER') then
    raise exception 'Pick a gender' using errcode = '22023';
  end if;
  update public.profiles set gender = v_gender where id = p_user;
  if not found then
    raise exception 'Person not found' using errcode = 'P0002';
  end if;
  insert into public.audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
  values ((select auth.uid()), 'gender_corrected', 'profiles', p_user, '{}'::jsonb);
end;
$$;
revoke all on function public.owner_set_member_gender(uuid, text) from public, anon;
grant execute on function public.owner_set_member_gender(uuid, text) to authenticated;

-- 4. A trainer can attach a photo to their own post --------------------------------------------------------------
-- Undo:  create or replace set_post_media with only the OWNER/RECEPTIONIST check.
create or replace function public.set_post_media(p_post_id uuid, p_path text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := (select auth.uid());
begin
  if not (private.has_any_role(array['OWNER','RECEPTIONIST']::public.app_role[])
          or (private.has_any_role(array['TRAINER']::public.app_role[])
              and exists (select 1 from public.gym_posts g where g.id = p_post_id and g.created_by = v_actor))) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  if p_path is null or p_path not like 'posts/' || p_post_id::text || '/%' or p_path like '%..%' then
    raise exception 'The image path must start with the post id' using errcode = '22023';
  end if;

  update public.gym_posts set media_path = p_path where id = p_post_id;
  if not found then
    raise exception 'Post not found' using errcode = 'P0002';
  end if;

  insert into public.audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
  values (v_actor, 'post_media_set', 'gym_posts', p_post_id, jsonb_build_object('path', p_path));
end;
$$;

-- 5. Payment method on spending, and salary payments -------------------------------------------------------------
-- Old calls (no p_method) still work: the new parameter has a default, and an update without it keeps the method.
-- A salary's expense row can only be removed by undoing the salary payment, so the two never disagree.
-- Undo:  drop function public.owner_pay_salary(uuid, date, numeric, public.payment_method, date, text),
--          public.owner_undo_salary_payment(uuid); drop table public.staff_salary_payments;
--        drop the four new functions and owner_expense_list, then recreate them from 20261116100000_finance_and_reports
--        and 20261115160000_equipment_costs (or their live definitions saved before apply);
--        alter table public.expenses drop column payment_method;
--        alter table public.equipment_costs drop column payment_method;
alter table public.expenses add column payment_method public.payment_method;
alter table public.equipment_costs add column payment_method public.payment_method;

create table public.staff_salary_payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete restrict,
  month date not null check (month = date_trunc('month', month)::date),
  amount numeric(12,2) not null check (amount > 0),
  payment_method public.payment_method not null,
  paid_on date not null,
  note text check (note is null or char_length(note) <= 300),
  expense_id uuid not null references public.expenses(id) on delete restrict,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (user_id, month)
);
create index idx_staff_salary_payments_expense on public.staff_salary_payments (expense_id);
alter table public.staff_salary_payments enable row level security;
revoke all on public.staff_salary_payments from public, anon, authenticated;
grant select on public.staff_salary_payments to authenticated;
create policy staff_salary_payments_read on public.staff_salary_payments for select to authenticated
  using (private.has_any_role(array['OWNER']::public.app_role[])
         or (user_id = (select auth.uid()) and private.has_any_role(array['RECEPTIONIST','TRAINER']::public.app_role[])));

drop function public.add_expense(text, numeric, date, text);
create function public.add_expense(p_category text, p_amount numeric, p_incurred_on date default null,
  p_note text default null, p_method public.payment_method default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := (select auth.uid());
  v_id uuid;
begin
  if not private.has_any_role(array['OWNER']::public.app_role[]) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  if p_amount is null or p_amount <= 0 then
    raise exception 'Amount must be more than zero' using errcode = '22023';
  end if;
  insert into public.expenses (category, amount, incurred_on, note, created_by, payment_method)
  values (btrim(p_category), p_amount, coalesce(p_incurred_on, (now() at time zone 'Asia/Kolkata')::date), nullif(btrim(p_note), ''), v_actor, p_method)
  returning id into v_id;
  insert into public.audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
  values (v_actor, 'expense_added', 'expenses', v_id, jsonb_build_object('category', btrim(p_category), 'amount', p_amount, 'method', p_method));
  return v_id;
end;
$$;

drop function public.update_expense(uuid, text, numeric, date, text);
create function public.update_expense(p_expense_id uuid, p_category text, p_amount numeric, p_incurred_on date,
  p_note text, p_method public.payment_method default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := (select auth.uid());
  v_old public.expenses;
begin
  if not private.has_any_role(array['OWNER']::public.app_role[]) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  if p_amount is null or p_amount <= 0 then
    raise exception 'Amount must be more than zero' using errcode = '22023';
  end if;
  select * into v_old from public.expenses where id = p_expense_id for update;
  if not found then
    raise exception 'Expense not found' using errcode = 'P0002';
  end if;
  if exists (select 1 from public.staff_salary_payments s where s.expense_id = p_expense_id) then
    raise exception 'This is a salary payment. Undo it from the salary page.' using errcode = '22023';
  end if;
  update public.expenses
     set category = btrim(p_category), amount = p_amount, incurred_on = coalesce(p_incurred_on, incurred_on),
         note = nullif(btrim(p_note), ''), payment_method = coalesce(p_method, payment_method), updated_at = now()
   where id = p_expense_id;
  insert into public.audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
  values (v_actor, 'expense_updated', 'expenses', p_expense_id,
          jsonb_build_object('from', jsonb_build_object('category', v_old.category, 'amount', v_old.amount, 'incurred_on', v_old.incurred_on),
                             'to', jsonb_build_object('category', btrim(p_category), 'amount', p_amount, 'incurred_on', p_incurred_on)));
end;
$$;

create or replace function public.delete_expense(p_expense_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := (select auth.uid());
  v_row public.expenses;
begin
  if not private.has_any_role(array['OWNER']::public.app_role[]) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  if exists (select 1 from public.staff_salary_payments s where s.expense_id = p_expense_id) then
    raise exception 'This is a salary payment. Undo it from the salary page.' using errcode = '22023';
  end if;
  delete from public.expenses where id = p_expense_id returning * into v_row;
  if not found then
    raise exception 'Expense not found' using errcode = 'P0002';
  end if;
  insert into public.audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
  values (v_actor, 'expense_deleted', 'expenses', p_expense_id,
          jsonb_build_object('category', v_row.category, 'amount', v_row.amount, 'incurred_on', v_row.incurred_on));
end;
$$;

drop function public.add_equipment_cost(uuid, text, numeric, date, text);
create function public.add_equipment_cost(p_equipment_id uuid, p_kind text, p_amount numeric, p_incurred_on date default null,
  p_note text default null, p_method public.payment_method default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := (select auth.uid());
  v_id uuid;
begin
  if not private.has_any_role(array['OWNER']::public.app_role[]) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  if p_amount is null or p_amount < 0 then
    raise exception 'Amount cannot be negative' using errcode = '22023';
  end if;
  if not exists (select 1 from public.equipment where id = p_equipment_id) then
    raise exception 'Equipment not found' using errcode = 'P0002';
  end if;
  insert into public.equipment_costs (equipment_id, kind, amount, incurred_on, note, created_by, payment_method)
  values (p_equipment_id, p_kind, p_amount, coalesce(p_incurred_on, (now() at time zone 'Asia/Kolkata')::date), nullif(btrim(p_note), ''), v_actor, p_method)
  returning id into v_id;
  insert into public.audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
  values (v_actor, 'equipment_cost_added', 'equipment_costs', v_id,
          jsonb_build_object('equipment_id', p_equipment_id, 'kind', p_kind, 'amount', p_amount, 'method', p_method));
  return v_id;
end;
$$;

drop function public.update_equipment_cost(uuid, text, numeric, date, text);
create function public.update_equipment_cost(p_cost_id uuid, p_kind text, p_amount numeric, p_incurred_on date,
  p_note text, p_method public.payment_method default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := (select auth.uid());
  v_old numeric;
begin
  if not private.has_any_role(array['OWNER']::public.app_role[]) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  if p_amount is null or p_amount < 0 then
    raise exception 'Amount cannot be negative' using errcode = '22023';
  end if;
  select amount into v_old from public.equipment_costs where id = p_cost_id for update;
  if not found then
    raise exception 'Cost not found' using errcode = 'P0002';
  end if;
  update public.equipment_costs
     set kind = p_kind, amount = p_amount, incurred_on = coalesce(p_incurred_on, incurred_on), note = nullif(btrim(p_note), ''),
         payment_method = coalesce(p_method, payment_method)
   where id = p_cost_id;
  insert into public.audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
  values (v_actor, 'equipment_cost_updated', 'equipment_costs', p_cost_id, jsonb_build_object('from', v_old, 'to', p_amount));
end;
$$;

drop function public.owner_expense_list(date, date);
create function public.owner_expense_list(p_from date, p_to date)
returns table(source text, id uuid, category text, amount numeric, incurred_on date, note text, equipment_id uuid,
  equipment_name text, payment_method public.payment_method)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.has_any_role(array['OWNER']::public.app_role[]) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  return query
  select * from (
    select 'EXPENSE'::text, e.id, e.category, e.amount, e.incurred_on, e.note, null::uuid, null::text, e.payment_method
      from public.expenses e where e.incurred_on between p_from and p_to
    union all
    select 'EQUIPMENT_COST'::text, c.id, initcap(c.kind), c.amount, c.incurred_on, c.note, c.equipment_id, q.name, c.payment_method
      from public.equipment_costs c left join public.equipment q on q.id = c.equipment_id
     where c.incurred_on between p_from and p_to
    union all
    select 'REPAIR'::text, i.id, 'Repair'::text, i.repair_cost, (i.resolved_at at time zone 'Asia/Kolkata')::date, i.title, i.equipment_id, q.name,
           null::public.payment_method
      from public.equipment_issues i left join public.equipment q on q.id = i.equipment_id
     where i.repair_cost is not null and i.resolved_at is not null
       and (i.resolved_at at time zone 'Asia/Kolkata')::date between p_from and p_to
  ) x order by 5 desc, 4 desc;
end;
$$;

create function public.owner_pay_salary(p_user uuid, p_month date, p_amount numeric, p_method public.payment_method,
  p_paid_on date, p_note text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := (select auth.uid());
  v_month date := date_trunc('month', p_month)::date;
  v_paid date := coalesce(p_paid_on, (now() at time zone 'Asia/Kolkata')::date);
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
  v_name text;
  v_expense uuid;
  v_id uuid;
begin
  if not private.has_any_role(array['OWNER']::public.app_role[]) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  if not exists (select 1 from public.user_roles r where r.user_id = p_user and r.role in ('TRAINER', 'RECEPTIONIST')) then
    raise exception 'Staff member not found' using errcode = '22023';
  end if;
  if v_month is null then
    raise exception 'Pick a month' using errcode = '22023';
  end if;
  if p_amount is null or p_amount <= 0 or round(p_amount, 2) <> p_amount then
    raise exception 'Enter an amount more than zero' using errcode = '22023';
  end if;
  if p_method is null or p_method = 'ONLINE_GATEWAY' then
    raise exception 'Choose cash, UPI, card, bank transfer or other' using errcode = '22023';
  end if;
  if char_length(v_note) > 300 then
    raise exception 'The note is too long' using errcode = '22023';
  end if;
  -- Two taps at once must not leave a spare expense behind.
  perform pg_advisory_xact_lock(hashtextextended('salary:' || p_user::text || v_month::text, 0));
  if exists (select 1 from public.staff_salary_payments s where s.user_id = p_user and s.month = v_month) then
    raise exception 'This month is already marked as paid' using errcode = '23505';
  end if;
  select coalesce(nullif(btrim(p.full_name), ''), 'Staff') into v_name from public.profiles p where p.id = p_user;
  insert into public.expenses (category, amount, incurred_on, note, created_by, payment_method)
  values ('Salary', p_amount, v_paid,
          left(coalesce(v_name, 'Staff') || ', ' || to_char(v_month, 'Mon YYYY') || coalesce(', ' || v_note, ''), 300),
          v_actor, p_method)
  returning id into v_expense;
  insert into public.staff_salary_payments (user_id, month, amount, payment_method, paid_on, note, expense_id, created_by)
  values (p_user, v_month, p_amount, p_method, v_paid, v_note, v_expense, v_actor)
  returning id into v_id;
  insert into public.audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
  values (v_actor, 'salary_paid', 'staff_salary_payments', v_id,
          jsonb_build_object('user', p_user, 'month', v_month, 'amount', p_amount, 'method', p_method));
  return v_id;
end;
$$;
revoke all on function public.owner_pay_salary(uuid, date, numeric, public.payment_method, date, text) from public, anon;
grant execute on function public.owner_pay_salary(uuid, date, numeric, public.payment_method, date, text) to authenticated;

create function public.owner_undo_salary_payment(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_row public.staff_salary_payments;
begin
  if not private.has_any_role(array['OWNER']::public.app_role[]) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  delete from public.staff_salary_payments where id = p_id returning * into v_row;
  if not found then
    raise exception 'Payment not found' using errcode = 'P0002';
  end if;
  delete from public.expenses where id = v_row.expense_id;
  insert into public.audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
  values ((select auth.uid()), 'salary_payment_undone', 'staff_salary_payments', p_id,
          jsonb_build_object('user', v_row.user_id, 'month', v_row.month, 'amount', v_row.amount));
end;
$$;
revoke all on function public.owner_undo_salary_payment(uuid) from public, anon;
grant execute on function public.owner_undo_salary_payment(uuid) to authenticated;

revoke all on function public.add_expense(text, numeric, date, text, public.payment_method),
  public.update_expense(uuid, text, numeric, date, text, public.payment_method),
  public.add_equipment_cost(uuid, text, numeric, date, text, public.payment_method),
  public.update_equipment_cost(uuid, text, numeric, date, text, public.payment_method),
  public.owner_expense_list(date, date) from public, anon;
grant execute on function public.add_expense(text, numeric, date, text, public.payment_method),
  public.update_expense(uuid, text, numeric, date, text, public.payment_method),
  public.add_equipment_cost(uuid, text, numeric, date, text, public.payment_method),
  public.update_equipment_cost(uuid, text, numeric, date, text, public.payment_method),
  public.owner_expense_list(date, date) to authenticated, service_role;

-- 6. Busy hours with names, for owner and reception --------------------------------------------------------------
-- Same days, hours (India time), members-only and overlap rule as owner_utilization.
-- Undo:  drop function public.staff_hour_visitors(integer, integer); put ARRAY['OWNER'] back in owner_utilization.
do $$
declare
  v_old text := pg_get_functiondef('public.owner_utilization(integer)'::regprocedure);
  v_new text := replace(v_old, $a$array['OWNER']::public.app_role[]$a$, $a$array['OWNER', 'RECEPTIONIST']::public.app_role[]$a$);
begin
  if v_new = v_old then raise exception 'owner_utilization is not as expected: nothing changed'; end if;
  execute v_new;
end;
$$;

create function public.staff_hour_visitors(p_hour integer, p_days integer default 30)
returns table(member_user_id uuid, full_name text, avatar_path text, visits integer, last_check_in timestamptz)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  if not private.has_any_role(array['OWNER', 'RECEPTIONIST']::public.app_role[]) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  if p_hour is null or p_hour not between 0 and 23 then
    raise exception 'Pick an hour' using errcode = '22023';
  end if;
  return query
  with slots as (
    select ((d::date + make_interval(hours => p_hour)) at time zone 'Asia/Kolkata') as s
      from generate_series((now() at time zone 'Asia/Kolkata')::date - (least(greatest(coalesce(p_days, 30), 1), 366) - 1),
                           (now() at time zone 'Asia/Kolkata')::date, interval '1 day') as d
  ), hits as (
    select a.member_user_id, count(*)::integer as visits, max(a.check_in) as last_check_in
      from slots sl
      join public.attendance_sessions a
        on a.check_in < sl.s + interval '1 hour' and coalesce(a.check_out, now()) > sl.s
     where private.person_kind(a.member_user_id) = 'MEMBER'
     group by a.member_user_id
  )
  select h.member_user_id, p.full_name, p.avatar_path, h.visits, h.last_check_in
    from hits h join public.profiles p on p.id = h.member_user_id
   order by h.visits desc, h.last_check_in desc;
end;
$$;
revoke all on function public.staff_hour_visitors(integer, integer) from public, anon;
grant execute on function public.staff_hour_visitors(integer, integer) to authenticated;

-- 7. Activity log ------------------------------------------------------------------------------------------------
-- What the team did (owner, reception, trainer). Plain members and system rows never show.
-- Adds the missing entries (sign-up approved or rejected, account added, role changed) as triggers, so every path
-- writes them: the deployed functions, the fingerprint reader and hand-run SQL.
-- The log is insert-only: no role the app or its functions use may change or delete a row.
-- Undo:  drop function public.owner_activity_log(timestamptz, uuid, integer);
--        drop trigger log_registration_decision on public.registration_requests;
--        drop trigger log_role_change on public.user_roles;
--        drop function private.log_registration_decision(), private.log_role_change();
--        drop index public.idx_audit_logs_created;
--        grant update, delete, truncate on public.audit_logs to service_role;
create index idx_audit_logs_created on public.audit_logs (created_at desc);
revoke update, delete, truncate on public.audit_logs from anon, authenticated, service_role;

create function private.log_registration_decision()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  begin
    insert into public.audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
    values (new.reviewed_by, case when new.status = 'APPROVED' then 'registration_approved' else 'registration_rejected' end,
            'registration_requests', new.id, jsonb_build_object('type', new.registration_type));
  exception when others then
    raise warning 'registration audit failed for %: %', new.id, sqlerrm;
  end;
  return new;
end;
$$;
revoke all on function private.log_registration_decision() from public, anon, authenticated;
create trigger log_registration_decision after update of status on public.registration_requests
  for each row when (old.status is distinct from new.status and new.status in ('APPROVED', 'REJECTED'))
  execute function private.log_registration_decision();

-- Blocking and unblocking a member already writes its own entry, so member status changes are skipped here.
create function private.log_role_change()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_row public.user_roles;
  v_action text;
begin
  begin
    if tg_op = 'DELETE' then v_row := old; else v_row := new; end if;
    if tg_op = 'INSERT' then
      v_action := case
        when exists (select 1 from public.user_roles r where r.user_id = v_row.user_id and r.id <> v_row.id) then 'role_added'
        when v_row.role in ('OWNER', 'RECEPTIONIST') then 'STAFF_ACCOUNT_CREATED'
        else 'account_created' end;
    elsif v_row.role = 'MEMBER' and (tg_op = 'DELETE' or old.role = 'MEMBER') then
      return v_row;
    else
      v_action := case when tg_op = 'DELETE' then 'role_removed' else 'role_changed' end;
    end if;
    insert into public.audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
    values (coalesce((select auth.uid()), v_row.assigned_by), v_action, 'user_roles', v_row.user_id,
            jsonb_build_object('role', v_row.role, 'status', v_row.status));
  exception when others then
    raise warning 'role audit failed for %: %', v_row.user_id, sqlerrm;
  end;
  return v_row;
end;
$$;
revoke all on function private.log_role_change() from public, anon, authenticated;
create trigger log_role_change after insert or delete or update of role, status on public.user_roles
  for each row execute function private.log_role_change();

-- Rows written in one transaction share a created_at, so a page keeps all ties ("with ties"): p_before never skips any.
create function public.owner_activity_log(p_before timestamptz default null, p_actor uuid default null, p_limit integer default 50)
returns table(id uuid, created_at timestamptz, actor_id uuid, actor_name text, actor_role text, action text,
  entity_type text, target_name text, metadata jsonb)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  if not private.has_any_role(array['OWNER']::public.app_role[]) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  return query
  with team as (
    select r.user_id,
           (array_agg(r.role::text order by (r.status = 'ACTIVE') desc,
                      array_position(array['OWNER', 'RECEPTIONIST', 'TRAINER'], r.role::text)))[1] as role
      from public.user_roles r
     where r.role in ('OWNER', 'RECEPTIONIST', 'TRAINER')
     group by r.user_id
  ), page as (
    select a.*, t.role as actor_role
      from public.audit_logs a join team t on t.user_id = a.actor_user_id
     where (p_before is null or a.created_at < p_before)
       and (p_actor is null or a.actor_user_id = p_actor)
     order by a.created_at desc
     fetch first (least(greatest(coalesce(p_limit, 50), 1), 200)) rows with ties
  )
  select g.id, g.created_at, g.actor_user_id, me.full_name, g.actor_role, g.action, g.entity_type,
    case g.entity_type
      when 'registration_requests' then (select x.full_name from public.registration_requests x where x.id = g.entity_id)
      when 'gym_posts' then (select x.title from public.gym_posts x where x.id = g.entity_id)
      when 'complaints' then (select x.title from public.complaints x where x.id = g.entity_id)
      when 'equipment_issues' then (select x.title from public.equipment_issues x where x.id = g.entity_id)
      when 'equipment_costs' then (select q.name from public.equipment q where q.id::text = coalesce(g.metadata ->> 'equipment_id',
                                     (select c.equipment_id::text from public.equipment_costs c where c.id = g.entity_id)))
      when 'expenses' then coalesce((select x.category from public.expenses x where x.id = g.entity_id), g.metadata ->> 'category')
      when 'devices' then (select x.device_name from public.devices x where x.id = g.entity_id)
      when 'message_templates' then coalesce((select x.name from public.message_templates x where x.id = g.entity_id), g.metadata ->> 'name')
      when 'invoices' then (select x.billing_snapshot ->> 'member_name' from public.invoices x where x.id = g.entity_id)
      else (select p.full_name from public.profiles p where p.id = coalesce(
              (select s.member_user_id from public.subscriptions s where s.id = g.entity_id),
              (select c.member_user_id from public.trainer_clients c where c.id = g.entity_id),
              (select m.member_user_id from public.member_device_mappings m where m.id = g.entity_id),
              (select b.member_user_id from public.body_measurements b where b.id = g.entity_id),
              (select s.user_id from public.staff_salary_payments s where s.id = g.entity_id),
              (select p2.id from public.profiles p2 where p2.id = g.entity_id),
              (select p3.id from public.profiles p3 where p3.id::text = coalesce(g.metadata ->> 'user', g.metadata ->> 'member'))))
    end,
    g.metadata
    from page g left join public.profiles me on me.id = g.actor_user_id
   order by g.created_at desc, g.id desc;
end;
$$;
revoke all on function public.owner_activity_log(timestamptz, uuid, integer) from public, anon;
grant execute on function public.owner_activity_log(timestamptz, uuid, integer) to authenticated;

-- 8. Editable messages -------------------------------------------------------------------------------------------
-- Undo:  drop trigger message_templates_log on public.message_templates;
--        drop trigger message_templates_set_updated_by on public.message_templates;
--        drop function private.log_message_template(), private.set_updated_by();
--        alter table public.message_templates drop column key, drop column updated_by,
--          drop constraint message_templates_kind_check,
--          add constraint message_templates_kind_check check (kind in ('GENERAL', 'EXPIRY_REMINDER'));
--        (first delete or re-kind rows that use the new kinds)
alter table public.message_templates
  add column key text unique check (key is null or char_length(btrim(key)) between 1 and 40),
  add column updated_by uuid references auth.users(id) on delete set null,
  drop constraint message_templates_kind_check,
  add constraint message_templates_kind_check
    check (kind in ('GENERAL', 'EXPIRY_REMINDER', 'REMINDER', 'WISH', 'WELCOME', 'BILL'));

create function private.set_updated_by()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_by := (select auth.uid());
  return new;
end;
$$;
revoke all on function private.set_updated_by() from public, anon, authenticated;
create trigger message_templates_set_updated_by before insert or update on public.message_templates
  for each row execute function private.set_updated_by();

create function private.log_message_template()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_row public.message_templates;
begin
  if tg_op = 'DELETE' then v_row := old; else v_row := new; end if;
  insert into public.audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
  values ((select auth.uid()),
          case tg_op when 'INSERT' then 'message_added' when 'UPDATE' then 'message_edited' else 'message_deleted' end,
          'message_templates', v_row.id, jsonb_build_object('name', v_row.name, 'key', v_row.key, 'kind', v_row.kind));
  return v_row;
end;
$$;
revoke all on function private.log_message_template() from public, anon, authenticated;
create trigger message_templates_log after insert or update or delete on public.message_templates
  for each row execute function private.log_message_template();

-- 9. Feedback: server only ---------------------------------------------------------------------------------------
-- RLS on with no policy and no grant to the app: only send-feedback writes it.
-- Several gyms (one project each) share one bucket, so every row says which gym: gym_ref is the project ref (stable),
-- gym_name is read here from the gym's public profile and may be missing.
-- Undo:  drop function public.add_feedback(uuid, text, text, text, text, text, text); drop table public.feedback;
create table public.feedback (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  role text,
  gym_ref text not null,
  gym_name text,
  place text not null check (char_length(place) between 1 and 80),
  details text not null check (char_length(details) between 1 and 2000),
  page text check (page is null or char_length(page) <= 200),
  app_version text check (app_version is null or char_length(app_version) <= 40),
  screenshot_key text,
  r2_key text,
  created_at timestamptz not null default now()
);
create index idx_feedback_user_day on public.feedback (user_id, created_at desc);
alter table public.feedback enable row level security;
revoke all on public.feedback from public, anon, authenticated;
grant select, update on public.feedback to service_role;

-- Returns null at the daily limit (10 in 24 hours). The lock stops a burst of parallel sends getting past it.
create function public.add_feedback(p_user uuid, p_role text, p_gym_ref text, p_place text, p_details text, p_page text,
  p_app_version text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
begin
  perform pg_advisory_xact_lock(hashtextextended('feedback:' || p_user::text, 0));
  if (select count(*) from public.feedback f where f.user_id = p_user and f.created_at > now() - interval '24 hours') >= 10 then
    return null;
  end if;
  insert into public.feedback (user_id, role, gym_ref, gym_name, place, details, page, app_version)
  values (p_user, p_role, p_gym_ref,
          (select nullif(btrim(g.gym_name), '') from public.gym_public_profile g order by g.id limit 1),
          p_place, p_details, p_page, p_app_version)
  returning id into v_id;
  return v_id;
end;
$$;
revoke all on function public.add_feedback(uuid, text, text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.add_feedback(uuid, text, text, text, text, text, text) to service_role;

-- 10. No renewal while one is waiting or a bill is unpaid --------------------------------------------------------
-- Checked where a NEW plan is sold: sell_membership and desk bills with a plan line. Not in start_membership, which
-- also runs when an automatic renewal bill is paid (that bill is itself "due" at that moment). A person with no plan
-- yet (first plan), services, paying, voiding and editing are untouched.
-- Could break: the older app shows the words RENEWAL_WAITING or BILL_UNPAID as the error.
-- Undo:  run the replace below backwards (remove the two inserted blocks), then
--        drop function private.assert_can_renew(uuid);
create function private.assert_can_renew(p_member uuid)
returns void language plpgsql set search_path = '' as $$
begin
  if not exists (select 1 from public.subscriptions where member_user_id = p_member and status <> 'CANCELLED') then
    return;
  end if;
  if exists (select 1 from public.subscriptions where member_user_id = p_member and status = 'SCHEDULED') then
    raise exception 'RENEWAL_WAITING' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.invoices where member_user_id = p_member and status = 'DUE') then
    raise exception 'BILL_UNPAID' using errcode = 'P0001';
  end if;
end;
$$;
revoke all on function private.assert_can_renew(uuid) from public, anon, authenticated;

do $$
declare
  v_old text := pg_get_functiondef('public.sell_membership(uuid, uuid, date, numeric, public.payment_method, text, uuid, text)'::regprocedure);
  v_anchor text := 'perform 1 from public.subscriptions where member_user_id = p_member_id for update;';
  v_new text := replace(v_old, v_anchor, v_anchor || E'\n  perform private.assert_can_renew(p_member_id);');
begin
  if v_new = v_old then raise exception 'sell_membership is not as expected: nothing changed'; end if;
  execute v_new;
end;
$$;

do $$
declare
  v_old text := pg_get_functiondef('private.issue_invoice(uuid, jsonb, date, text, uuid, text, uuid, boolean)'::regprocedure);
  v_anchor text := 'v_number := v_set.invoice_prefix';
  v_new text := replace(v_old, v_anchor,
    $b$if p_source = 'DESK' and exists (select 1 from jsonb_array_elements(p_lines) e where e ->> 'kind' = 'MEMBERSHIP') then
    perform 1 from public.subscriptions where member_user_id = p_member_id for update;
    perform private.assert_can_renew(p_member_id);
  end if;

  $b$ || v_anchor);
begin
  if v_new = v_old then raise exception 'issue_invoice is not as expected: nothing changed'; end if;
  execute v_new;
end;
$$;
