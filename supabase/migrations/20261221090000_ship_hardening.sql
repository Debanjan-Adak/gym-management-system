-- Ship hardening from the break-it tests (GitHub issues #9, #11, #15, #18, #26).
-- Additive only: no table, function or policy is dropped, recreated or replaced.

-- #9: one person, one phone number. Phones are stored normalised (+91XXXXXXXXXX); 0 duplicates on 21 Dec 2026.
create unique index if not exists profiles_phone_key on public.profiles (phone) where phone is not null;

-- #11: anon and authenticated never need TRUNCATE, TRIGGER or REFERENCES (PostgREST cannot use them; RLS does not cover TRUNCATE).
revoke truncate, trigger, references on all tables in schema public from anon, authenticated;
alter default privileges for role postgres in schema public revoke truncate, trigger, references on tables from anon, authenticated;

-- #15: length limits on free-text columns. NOT VALID: new and edited rows are checked at once; existing rows are
-- validated below (every current value is well under these limits).
alter table public.gym_posts                   add constraint gym_posts_body_len                   check (body is null or char_length(body) <= 2000) not valid;
alter table public.gym_public_profile          add constraint gym_public_profile_description_len   check (description is null or char_length(description) <= 1000) not valid;
alter table public.gym_public_profile          add constraint gym_public_profile_address_len       check (address is null or char_length(address) <= 300) not valid;
alter table public.membership_plans            add constraint membership_plans_description_len     check (description is null or char_length(description) <= 500) not valid;
-- Notifications are written by triggers that may copy a 2000-letter chat or complaint, so their limits sit well above that.
alter table public.notifications               add constraint notifications_title_len              check (char_length(title) <= 300) not valid;
alter table public.notifications               add constraint notifications_body_len               check (body is null or char_length(body) <= 4000) not valid;
alter table public.payments                    add constraint payments_notes_len                   check (notes is null or char_length(notes) <= 500) not valid;
alter table public.subscriptions               add constraint subscriptions_notes_len              check (notes is null or char_length(notes) <= 500) not valid;
alter table public.trainer_application_details add constraint trainer_application_details_bio_len  check (bio is null or char_length(bio) <= 600) not valid;
alter table public.equipment_issues            add constraint equipment_issues_description_len     check (char_length(description) <= 1000) not valid;
alter table public.conversations               add constraint conversations_title_len              check (title is null or char_length(title) <= 300) not valid;
alter table public.workout_plans               add constraint workout_plans_title_len              check (char_length(title) <= 120) not valid;
alter table public.workout_sessions            add constraint workout_sessions_title_len           check (char_length(title) <= 120) not valid;
alter table public.trainer_targets             add constraint trainer_targets_notes_len            check (notes is null or char_length(notes) <= 500) not valid;

alter table public.gym_posts                   validate constraint gym_posts_body_len;
alter table public.gym_public_profile          validate constraint gym_public_profile_description_len;
alter table public.gym_public_profile          validate constraint gym_public_profile_address_len;
alter table public.membership_plans            validate constraint membership_plans_description_len;
alter table public.notifications               validate constraint notifications_title_len;
alter table public.notifications               validate constraint notifications_body_len;
alter table public.payments                    validate constraint payments_notes_len;
alter table public.subscriptions               validate constraint subscriptions_notes_len;
alter table public.trainer_application_details validate constraint trainer_application_details_bio_len;
alter table public.equipment_issues            validate constraint equipment_issues_description_len;
alter table public.conversations               validate constraint conversations_title_len;
alter table public.workout_plans               validate constraint workout_plans_title_len;
alter table public.workout_sessions            validate constraint workout_sessions_title_len;
alter table public.trainer_targets             validate constraint trainer_targets_notes_len;

-- #18: the database clock is UTC; "today" for the gym is India time.
alter table public.exercise_prs    alter column achieved_on set default ((now() at time zone 'Asia/Kolkata')::date);
alter table public.trainer_clients alter column started_on  set default ((now() at time zone 'Asia/Kolkata')::date);

-- #26: covering indexes for foreign keys used in joins and member deletes.
create index if not exists payments_recorded_by_idx                 on public.payments (recorded_by);
create index if not exists invoices_created_by_idx                  on public.invoices (created_by);
create index if not exists subscriptions_created_by_idx             on public.subscriptions (created_by);
create index if not exists attendance_sessions_manually_closed_idx  on public.attendance_sessions (manually_closed_by);
create index if not exists body_measurements_recorded_by_idx        on public.body_measurements (recorded_by);
create index if not exists invoice_lines_plan_idx                   on public.invoice_lines (plan_id);
create index if not exists registration_payments_subscription_idx   on public.registration_payments (subscription_id);
create index if not exists workout_plans_trainer_idx                on public.workout_plans (trainer_user_id);
create index if not exists yoga_class_events_subscription_idx       on public.yoga_class_events (subscription_id);
create index if not exists trainer_clients_assigned_by_idx          on public.trainer_clients (assigned_by);
