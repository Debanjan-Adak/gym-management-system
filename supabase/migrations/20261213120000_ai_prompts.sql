-- The owner writes the instructions markr. Intelligence follows for each job. The Edge Function always adds its own
-- fixed rules (safety limits and the answer format) after the owner's text, and those win over it.

create table public.ai_prompts (
  task public.ai_feature_type primary key,
  prompt text not null check (char_length(btrim(prompt)) between 1 and 4000),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles(id) on delete set null
);

alter table public.ai_prompts enable row level security;
create policy ai_prompts_owner_all on public.ai_prompts for all to authenticated
  using (private.has_any_role(array['OWNER']::public.app_role[]))
  with check (private.has_any_role(array['OWNER']::public.app_role[]));

revoke all on public.ai_prompts from anon;
grant select, insert, update, delete on public.ai_prompts to authenticated;
