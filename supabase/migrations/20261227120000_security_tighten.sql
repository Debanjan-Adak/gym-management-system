-- Security tightening. Applied to gym-management-dev on 27 Dec 2026. Each section stands alone; "Undo" gives the old definition and
-- "Check" a read-only query that shows the problem before and the fix after.
-- Order: publish the app build before section 3 (older builds still read satisfaction_note straight from the table).

-- 1. Equipment issues: only the columns the app sends can be set on insert -----------------------------------------
-- Before: table-wide INSERT, so a member could set repair_cost, resolved_at, resolution_note (they show up as money
-- spent). The owner is the same database role: the app's owner insert uses these six columns, status changes use the
-- existing UPDATE column grants, and the cost goes through set_issue_repair_cost (security definer). Nothing else needed.
-- Could break: any other client or script that inserts more columns as a signed-in user.
-- Undo:  revoke insert (equipment_id, reported_by, title, description, priority, status) on public.equipment_issues from authenticated;
--        grant insert on public.equipment_issues to authenticated;
-- Check (true before, false after):
--   select has_column_privilege('authenticated', 'public.equipment_issues', 'repair_cost', 'insert');
revoke insert on public.equipment_issues from authenticated;
grant insert (equipment_id, reported_by, title, description, priority, status) on public.equipment_issues to authenticated;

-- 2. Sign-up health answers: never readable through registration_requests ------------------------------------------
-- Before: reception reads the whole row (and gets it over realtime), health answers included, until the account exists.
-- The answers are moved, as the row is written, to a table no signed-in user can reach, and copied to the member's
-- health profile when the account is linked, as today. The sign-up function and every screen stay as they are: no
-- screen reads health from the request.
-- Could break: a failed copy now leaves the answers in private.registration_health (service access only), not in the row.
-- Undo:  update public.registration_requests r set form_data = r.form_data || jsonb_build_object('health', h.health)
--          from private.registration_health h where h.request_id = r.id;
--        drop trigger hold_registration_health on public.registration_requests;
--        drop function private.hold_registration_health();
--        drop table private.registration_health;
--        and restore the two functions:
--   copy_registration_health: v_health jsonb := new.form_data -> 'health'; ... and after the upsert
--        update public.registration_requests set form_data = form_data - 'health' where id = new.id;
--   drop_rejected_registration_health: begin new.form_data := new.form_data - 'health'; return new; end;
-- Check (above 0 before, 0 after):
--   select count(*) from public.registration_requests where form_data ? 'health';
create table private.registration_health (
  request_id uuid primary key references public.registration_requests (id) on delete cascade deferrable initially deferred,
  health jsonb not null
);
alter table private.registration_health enable row level security;
revoke all on private.registration_health from public, anon, authenticated;

create function private.hold_registration_health()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.form_data ? 'health' then
    insert into private.registration_health (request_id, health) values (new.id, new.form_data -> 'health')
      on conflict (request_id) do update set health = excluded.health;
    new.form_data := new.form_data - 'health';
  end if;
  return new;
end;
$$;
create trigger hold_registration_health before insert on public.registration_requests
  for each row execute function private.hold_registration_health();

create or replace function private.copy_registration_health()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_health jsonb;
begin
  select health into v_health from private.registration_health where request_id = new.id;
  if new.registration_type <> 'MEMBER' or v_health is null or jsonb_typeof(v_health) <> 'object' then return new; end if;
  begin
    if not exists (select 1 from public.member_health_profiles where user_id = new.auth_user_id) then
      perform private.upsert_health_profile(
        new.auth_user_id,
        (v_health - private.health_staff_only_keys())
          || jsonb_build_object('consent_at', case when v_health ->> 'consent' = 'true' then new.submitted_at end),
        new.auth_user_id
      );
    end if;
    delete from private.registration_health where request_id = new.id;
  exception when others then
    raise warning 'copy registration health failed for request %: %', new.id, sqlerrm;
  end;
  return new;
end;
$$;

create or replace function private.drop_rejected_registration_health()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  delete from private.registration_health where request_id = new.id;
  new.form_data := new.form_data - 'health';
  return new;
end;
$$;

-- Rows already waiting.
insert into private.registration_health (request_id, health)
  select id, form_data -> 'health' from public.registration_requests where form_data ? 'health';
update public.registration_requests set form_data = form_data - 'health' where form_data ? 'health';

-- 3. Complaints ----------------------------------------------------------------------------------------------------
-- Before: a member could set action_taken, the rating, vote_count and dates while inserting; anyone who could see a
-- shared complaint could also read assigned_to and the author's satisfaction_note.
-- Could break: app builds from before complaint_satisfaction_note (their "action taken" panel errors): publish the app
-- first. A new column on complaints will need its own SELECT grant, and select=* on the table no longer works.
-- Undo:  revoke select, insert on public.complaints from authenticated;  -- also drops the column grants
--        grant select, insert on public.complaints to authenticated;
--        drop function public.complaint_satisfaction_note(uuid);
-- Check (true, true before; false, false after):
--   select has_column_privilege('authenticated', 'public.complaints', 'vote_count', 'insert'),
--          has_column_privilege('authenticated', 'public.complaints', 'satisfaction_note', 'select');
revoke insert on public.complaints from authenticated;
grant insert (created_by, category, title, description, status, visibility) on public.complaints to authenticated;

revoke select on public.complaints from authenticated;
grant select (id, created_by, category, title, description, priority, status, visibility, resolved_at, created_at,
              updated_at, vote_count, action_taken, action_taken_at, action_taken_by, satisfaction_rating, rated_at)
  on public.complaints to authenticated;

create function public.complaint_satisfaction_note(p_complaint_id uuid)
returns text language sql stable security definer set search_path = '' as $$
  select c.satisfaction_note from public.complaints c
   where c.id = p_complaint_id
     and (c.created_by = (select auth.uid()) or private.has_any_role(array['OWNER', 'RECEPTIONIST']::public.app_role[]));
$$;
revoke all on function public.complaint_satisfaction_note(uuid) from public, anon;
grant execute on function public.complaint_satisfaction_note(uuid) to authenticated;

-- 4. Public trainer results: only members who turned sharing on ----------------------------------------------------
-- Before: everyone with four weeks of measurements appeared, those who had not opted in as "Member 1".
-- Could break: a trainer's public page shows fewer rows, or none.
-- Undo:  run create or replace function public.trainer_results from 20261118110000_body_measurements_and_results.sql.
-- Check (before: rows with a label like 'Member 1' can appear; after: none for people with sharing off):
--   select pg_get_functiondef('public.trainer_results(uuid)'::regprocedure) like '%and p.share_transformation%';
do $$
declare
  v_old text := pg_get_functiondef('public.trainer_results(uuid)'::regprocedure);
  v_new text := replace(v_old, 'where per.d1 - per.d0 >= 28', 'where per.d1 - per.d0 >= 28 and p.share_transformation');
begin
  if v_new = v_old then raise exception 'trainer_results is not as expected: nothing changed'; end if;
  execute v_new;
end;
$$;

-- 5. Member photos: a file cannot be moved into someone else's folder ----------------------------------------------
-- Before: the update check only named the bucket.
-- Could break: nothing the app does (it never moves photos).
-- Undo:  alter policy member_photos_update on storage.objects with check (bucket_id = 'member-photos');
-- Check:  select with_check from pg_policies where schemaname = 'storage' and policyname = 'member_photos_update';
alter policy member_photos_update on storage.objects
  with check (bucket_id = 'member-photos'
    and ((storage.foldername(name))[1] = (select auth.uid())::text
         or private.has_any_role(array['OWNER', 'RECEPTIONIST']::public.app_role[])));

-- 6. A trainer's access ends with the role -------------------------------------------------------------------------
-- Before: an ACTIVE client link was enough, so a suspended trainer kept reading their clients' records.
-- Could break: a trainer with client links but no ACTIVE TRAINER role sees nothing of those clients (intended).
-- Undo:  the same two statements without the has_any_role line.
-- Check (links that still give access to someone who is not an active trainer):
--   select count(*) from public.trainer_clients tc where tc.status = 'ACTIVE' and not exists (select 1
--     from public.user_roles r where r.user_id = tc.trainer_user_id and r.role = 'TRAINER' and r.status = 'ACTIVE');
--   select prosrc like '%has_any_role%' from pg_proc where oid = 'private.is_assigned_trainer(uuid)'::regprocedure;
create or replace function private.is_assigned_trainer(p_member_user_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select private.has_any_role(array['TRAINER']::public.app_role[])
    and exists (
      select 1 from public.trainer_clients tc
       where tc.trainer_user_id = (select auth.uid())
         and tc.member_user_id = p_member_user_id
         and tc.status = 'ACTIVE'
         and tc.started_on <= current_date
         and (tc.ended_on is null or tc.ended_on >= current_date));
$$;

alter policy member_photos_read on storage.objects
  using (bucket_id = 'member-photos' and (
    (storage.foldername(name))[1] = (select auth.uid())::text
    or private.has_any_role(array['OWNER', 'RECEPTIONIST']::public.app_role[])
    or (private.has_any_role(array['TRAINER']::public.app_role[]) and exists (
      select 1 from public.trainer_clients tc
       where tc.trainer_user_id = (select auth.uid())
         and tc.status = 'ACTIVE'
         and tc.member_user_id::text = (storage.foldername(objects.name))[1]))));
