-- Applied 12 Dec 2026 with the owner's go-ahead. Changes the live fingerprint-reader functions.
-- Receptionists use the reader like trainers: they count as staff (person_kind RECEPTIONIST), the door always opens
-- for them, they never count towards occupancy and are never auto-closed, and the owner's "one visit a day" rule
-- applies to members only (staff go out and come back).


create or replace function private.person_kind(p_user uuid)
returns text language sql stable security definer set search_path = '' as $$
  select case
    when exists (select 1 from public.user_roles where user_id = p_user and role = 'MEMBER' and status = 'ACTIVE') then 'MEMBER'
    when exists (select 1 from public.user_roles where user_id = p_user and role = 'TRAINER' and status = 'ACTIVE') then 'TRAINER'
    when exists (select 1 from public.user_roles where user_id = p_user and role = 'RECEPTIONIST' and status = 'ACTIVE') then 'RECEPTIONIST'
    else null
  end;
$$;

create or replace function private.device_status_letter(p_user uuid, p_date date)
returns character language sql stable security definer set search_path = '' as $$
  select (case
    when exists (select 1 from public.user_roles where user_id = p_user and role in ('TRAINER', 'RECEPTIONIST') and status = 'ACTIVE') then 'a'
    when exists (select 1 from public.user_roles where user_id = p_user and role in ('TRAINER', 'RECEPTIONIST'))
     and not exists (select 1 from public.user_roles where user_id = p_user and role = 'MEMBER') then 'e'
    when not exists (select 1 from public.user_roles where user_id = p_user and role = 'MEMBER' and status = 'ACTIVE')
      or exists (select 1 from public.member_archive where member_user_id = p_user) then 'b'
    when exists (select 1 from public.subscriptions s where s.member_user_id = p_user and s.status in ('ACTIVE', 'SCHEDULED')
                  and p_date between s.start_date and s.end_date) then 'a'
    when exists (select 1 from public.subscriptions s where s.member_user_id = p_user and s.status = 'FROZEN') then 'f'
    when not exists (select 1 from public.subscriptions s where s.member_user_id = p_user and s.status <> 'CANCELLED') then 'a'
    else 'e'
  end)::char(1);
$$;

create or replace function private.device_access_status(p_user uuid, p_date date)
returns text language sql stable security definer set search_path = '' as $$
  select case
    when exists (select 1 from public.user_roles where user_id = p_user and role in ('TRAINER', 'RECEPTIONIST') and status = 'ACTIVE') then 'TRAINER'
    when not exists (select 1 from public.user_roles where user_id = p_user and role = 'MEMBER' and status = 'ACTIVE') then 'BLOCKED'
    when exists (select 1 from public.subscriptions s
                  where s.member_user_id = p_user and s.status in ('ACTIVE', 'SCHEDULED')
                    and p_date between s.start_date and s.end_date) then 'ACTIVE'
    when exists (select 1 from public.subscriptions s where s.member_user_id = p_user and s.status = 'FROZEN') then 'FROZEN'
    else 'EXPIRED'
  end;
$$;

-- Staff sessions are never auto-closed, and never counted as occupancy (was: everyone except trainers).
do $do$
declare d text;
begin
  d := pg_get_functiondef('public.close_stale_sessions()'::regprocedure);
  if position($a$is distinct from 'TRAINER'$a$ in d) > 0 then
    d := replace(d, $a$private.person_kind(s.member_user_id) is distinct from 'TRAINER'$a$,
                    $b$coalesce(private.person_kind(s.member_user_id), '') not in ('TRAINER', 'RECEPTIONIST')$b$);
    execute d;
  end if;

  -- "One visit a day" (allow_multiple_entries = false) applies to members only: staff go out and come back.
  d := pg_get_functiondef('public.process_attendance_event(text,text,text,uuid,public.attendance_event_type,bigint,timestamptz,text)'::regprocedure);
  if position($a$elsif not coalesce((select allow_multiple_entries$a$ in d) > 0 then
    d := replace(d, $a$elsif not coalesce((select allow_multiple_entries$a$, $b$elsif v_kind = 'MEMBER' and not coalesce((select allow_multiple_entries$b$);
    execute d;
  elsif position($a$v_kind = 'MEMBER' and not coalesce((select allow_multiple_entries$a$ in d) = 0 then
    raise exception 'process_attendance_event anchor not found';
  end if;
end
$do$;

