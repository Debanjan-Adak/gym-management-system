-- Server-side length limits on free text people can write directly (NOT VALID: new and changed rows are checked, old rows are left alone).
alter table public.profiles add constraint profiles_full_name_len check (full_name is null or char_length(full_name) <= 120) not valid;
alter table public.profiles add constraint profiles_address_len check (address is null or char_length(address) <= 500) not valid;
alter table public.registration_requests add constraint registration_full_name_len check (full_name is null or char_length(full_name) <= 120) not valid;
alter table public.complaints add constraint complaints_title_len check (char_length(title) <= 120) not valid;
alter table public.complaints add constraint complaints_description_len check (description is null or char_length(description) <= 2000) not valid;
alter table public.complaint_comments add constraint complaint_comments_len check (char_length(comment) <= 1000) not valid;
alter table public.messages add constraint messages_body_len check (char_length(body) <= 2000) not valid;
alter table public.trainer_profiles add constraint trainer_profiles_bio_len check (bio is null or char_length(bio) <= 1000) not valid;
alter table public.exercise_prs add constraint exercise_prs_note_len check (note is null or char_length(note) <= 300) not valid;
alter table public.workout_exercises add constraint workout_exercises_notes_len check (notes is null or char_length(notes) <= 500) not valid;

-- One account per email whatever the capitals.
create unique index if not exists profiles_email_lower_key on public.profiles (lower(email)) where email is not null;

-- Foreign keys on the tables members and staff hit all day.
create index if not exists payments_subscription_member_idx on public.payments (subscription_id, member_user_id);
create index if not exists payments_invoice_member_idx on public.payments (invoice_id, member_user_id);
create index if not exists workout_confirmations_session_member_idx on public.workout_confirmations (workout_session_id, member_user_id);
create index if not exists workout_sessions_assignment_idx on public.workout_sessions (trainer_client_id, trainer_user_id, member_user_id);
create index if not exists training_appointments_assignment_idx on public.training_appointments (trainer_client_id, trainer_user_id, member_user_id);
create index if not exists attendance_sessions_entry_event_idx on public.attendance_sessions (entry_event_id, member_user_id);
create index if not exists attendance_sessions_exit_event_idx on public.attendance_sessions (exit_event_id, member_user_id);
create index if not exists equipment_issues_equipment_idx on public.equipment_issues (equipment_id);
create index if not exists exercise_prs_exercise_idx on public.exercise_prs (exercise_id);
create index if not exists nutrition_entries_food_idx on public.nutrition_entries (food_id);
create index if not exists post_votes_user_idx on public.post_votes (user_id);
create index if not exists post_comments_author_idx on public.post_comments (author_id);
create index if not exists complaint_votes_user_idx on public.complaint_votes (user_id);
create index if not exists invoice_lines_subscription_idx on public.invoice_lines (subscription_id);
create index if not exists exercises_owner_idx on public.exercises (owner_user_id);
