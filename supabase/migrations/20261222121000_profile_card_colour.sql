-- The colour a member picks for their gym card. Empty means the colour the app gives them today. Members change only their
-- own row (profiles_update_own); staff read it, so the card they send looks the same.
alter table public.profiles
  add column if not exists card_colour text
  constraint profiles_card_colour_known check (card_colour in ('orange', 'lilac', 'pink', 'yellow', 'blue'));

grant select (card_colour), update (card_colour) on public.profiles to authenticated;
