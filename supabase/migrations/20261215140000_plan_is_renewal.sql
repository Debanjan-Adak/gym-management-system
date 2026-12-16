-- A renewal plan is offered only when a member renews (bills for a previous active member), never to a new member
-- and never on the public plans list. Existing plans stay as they were.
alter table public.membership_plans add column if not exists is_renewal boolean not null default false;
