-- A bodyweight PR (reps only) is valid: any one of weight, reps, time or distance is enough.
alter table public.exercise_prs drop constraint exercise_prs_check;
alter table public.exercise_prs add constraint exercise_prs_has_value check (num_nonnulls(weight_kg, reps, duration_seconds, distance_m) >= 1);
