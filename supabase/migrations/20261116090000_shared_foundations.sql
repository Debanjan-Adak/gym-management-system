-- Shared foundations for the docs/changes.md batch (applied first so parallel work does not collide).
-- Additive only: one new table, one new column, three storage buckets with policies, and a missing grant.

-- 1. Owner plan editor writes through the Data API. RLS already limits writes to OWNER; the grant was missing.
grant insert, update on public.membership_plans to authenticated;

-- 2. Non-working days the owner marks on a calendar. Trainer scheduling skips these days.
create table if not exists public.gym_closures (
  closed_on date primary key,
  reason text check (reason is null or char_length(reason) <= 120),
  created_by uuid not null default auth.uid() references auth.users (id),
  created_at timestamptz not null default now()
);
alter table public.gym_closures enable row level security;
create policy gym_closures_read on public.gym_closures for select to authenticated
  using (private.has_any_role(array['OWNER','RECEPTIONIST','TRAINER','MEMBER']::public.app_role[]));
create policy gym_closures_owner_insert on public.gym_closures for insert to authenticated
  with check (private.has_any_role(array['OWNER']::public.app_role[]) and created_by = (select auth.uid()));
create policy gym_closures_owner_update on public.gym_closures for update to authenticated
  using (private.has_any_role(array['OWNER']::public.app_role[]))
  with check (private.has_any_role(array['OWNER']::public.app_role[]));
create policy gym_closures_owner_delete on public.gym_closures for delete to authenticated
  using (private.has_any_role(array['OWNER']::public.app_role[]));
grant select, insert, update, delete on public.gym_closures to authenticated;

-- 3. Date of birth (birthday reminders). authenticated has no UPDATE on profiles, so writes go through RPCs.
alter table public.profiles add column if not exists date_of_birth date
  check (date_of_birth is null or (date_of_birth > date '1900-01-01' and date_of_birth <= current_date));

-- 4. Storage buckets.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('equipment-images', 'equipment-images', true, 2097152, array['image/jpeg','image/png','image/webp']),
  ('gym-branding',     'gym-branding',     true, 1048576, array['image/jpeg','image/png','image/webp']),
  ('member-photos',    'member-photos',    false, 2097152, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

create policy equipment_images_owner_all on storage.objects for all to authenticated
  using (bucket_id = 'equipment-images' and private.has_any_role(array['OWNER']::public.app_role[]))
  with check (bucket_id = 'equipment-images' and private.has_any_role(array['OWNER']::public.app_role[]));
create policy gym_branding_owner_all on storage.objects for all to authenticated
  using (bucket_id = 'gym-branding' and private.has_any_role(array['OWNER']::public.app_role[]))
  with check (bucket_id = 'gym-branding' and private.has_any_role(array['OWNER']::public.app_role[]));

-- Member photos live at '<member uuid>/<file>'.
create policy member_photos_read on storage.objects for select to authenticated using (
  bucket_id = 'member-photos' and (
    (storage.foldername(name))[1] = (select auth.uid())::text
    or private.has_any_role(array['OWNER','RECEPTIONIST']::public.app_role[])
    or exists (select 1 from public.trainer_clients tc
               where tc.trainer_user_id = (select auth.uid()) and tc.status = 'ACTIVE'
                 and tc.member_user_id::text = (storage.foldername(name))[1])));
create policy member_photos_insert on storage.objects for insert to authenticated with check (
  bucket_id = 'member-photos' and ((storage.foldername(name))[1] = (select auth.uid())::text
    or private.has_any_role(array['OWNER','RECEPTIONIST']::public.app_role[])));
create policy member_photos_update on storage.objects for update to authenticated
  using (bucket_id = 'member-photos' and ((storage.foldername(name))[1] = (select auth.uid())::text
    or private.has_any_role(array['OWNER','RECEPTIONIST']::public.app_role[])))
  with check (bucket_id = 'member-photos');
create policy member_photos_delete on storage.objects for delete to authenticated using (
  bucket_id = 'member-photos' and ((storage.foldername(name))[1] = (select auth.uid())::text
    or private.has_any_role(array['OWNER','RECEPTIONIST']::public.app_role[])));
