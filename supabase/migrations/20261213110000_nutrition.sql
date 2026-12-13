-- Nutrition calculator.
-- * foods: the gym's lookup table, values per 100 g. The owner maintains it; everyone signed in can read it.
-- * nutrition_entries: what a member ate (food + grams + meal) on a day. Totals are worked out from the lookup table,
--   never by the AI. The member manages their own; the owner and their assigned trainer can read them.
-- * markr. Intelligence writes a nutrition report from those totals (ai_feature_type NUTRITION_REPORT, saved in
--   ai_reports); the member can read their own reports.

alter type public.ai_feature_type add value if not exists 'NUTRITION_REPORT';

create table public.foods (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (char_length(btrim(name)) between 1 and 80),
  aliases text[] not null default '{}',
  kcal numeric(6,1) not null check (kcal between 0 and 900),
  protein_g numeric(5,1) not null default 0 check (protein_g between 0 and 100),
  carbs_g numeric(5,1) not null default 0 check (carbs_g between 0 and 100),
  fat_g numeric(5,1) not null default 0 check (fat_g between 0 and 100),
  fibre_g numeric(5,1) check (fibre_g between 0 and 100),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.nutrition_entries (
  id uuid primary key default gen_random_uuid(),
  member_user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  eaten_on date not null,
  meal text not null check (meal in ('BREAKFAST', 'LUNCH', 'DINNER', 'SNACK')),
  food_id uuid not null references public.foods(id) on delete restrict,
  grams numeric(6,1) not null check (grams > 0 and grams <= 3000),
  created_at timestamptz not null default now()
);
create index nutrition_entries_member_day on public.nutrition_entries (member_user_id, eaten_on);

alter table public.foods enable row level security;
alter table public.nutrition_entries enable row level security;

create policy foods_read on public.foods for select to authenticated
  using (private.has_any_role(array['OWNER', 'RECEPTIONIST', 'TRAINER', 'MEMBER']::public.app_role[]));
create policy foods_owner_write on public.foods for all to authenticated
  using (private.has_any_role(array['OWNER']::public.app_role[])) with check (private.has_any_role(array['OWNER']::public.app_role[]));

create policy nutrition_entries_own on public.nutrition_entries for all to authenticated
  using (member_user_id = (select auth.uid()))
  with check (member_user_id = (select auth.uid()) and private.has_any_role(array['MEMBER']::public.app_role[])
              and eaten_on between current_date - 60 and current_date + 1);
create policy nutrition_entries_staff_read on public.nutrition_entries for select to authenticated
  using (private.is_assigned_trainer(member_user_id) or private.has_any_role(array['OWNER']::public.app_role[]));

create policy ai_reports_own_nutrition_read on public.ai_reports for select to authenticated
  using (report_type = 'NUTRITION_REPORT' and generated_by = (select auth.uid()));

revoke all on public.foods, public.nutrition_entries from anon;
grant select, insert, update, delete on public.foods, public.nutrition_entries to authenticated;
