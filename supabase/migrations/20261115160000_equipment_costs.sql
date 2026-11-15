-- Equipment costs the owner enters at any time (maintenance, servicing, parts, purchase, other).
-- They come off revenue together with the repair costs entered on equipment issues.
--
-- Additive: one new table and three owner-only functions. The only existing object touched is owner_revenue_series,
-- replaced with the same signature and columns so that its "repair_cost" column now also counts these entries.

create table if not exists public.equipment_costs (
  id uuid primary key default gen_random_uuid(),
  equipment_id uuid not null references public.equipment (id) on delete cascade,
  kind text not null check (kind in ('MAINTENANCE', 'REPAIR', 'PARTS', 'PURCHASE', 'OTHER')),
  amount numeric(10,2) not null check (amount >= 0),
  incurred_on date not null default ((now() at time zone 'Asia/Kolkata')::date),
  note text check (note is null or char_length(note) <= 300),
  created_by uuid references auth.users (id),
  created_at timestamptz not null default now()
);
create index if not exists equipment_costs_equipment_idx on public.equipment_costs (equipment_id, incurred_on desc);
create index if not exists equipment_costs_date_idx on public.equipment_costs (incurred_on);

alter table public.equipment_costs enable row level security;
create policy equipment_costs_owner_read on public.equipment_costs
  for select to authenticated
  using (private.has_any_role(array['OWNER']::public.app_role[]));

create or replace function public.add_equipment_cost(p_equipment_id uuid, p_kind text, p_amount numeric, p_incurred_on date default null, p_note text default null)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_id uuid;
begin
  if not private.has_any_role(array['OWNER']::public.app_role[]) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  if p_amount is null or p_amount < 0 then
    raise exception 'Amount cannot be negative' using errcode = '22023';
  end if;
  if not exists (select 1 from public.equipment where id = p_equipment_id) then
    raise exception 'Equipment not found' using errcode = 'P0002';
  end if;
  insert into public.equipment_costs (equipment_id, kind, amount, incurred_on, note, created_by)
  values (p_equipment_id, p_kind, p_amount, coalesce(p_incurred_on, (now() at time zone 'Asia/Kolkata')::date), nullif(btrim(p_note), ''), v_actor)
  returning id into v_id;
  insert into public.audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
  values (v_actor, 'equipment_cost_added', 'equipment_costs', v_id, jsonb_build_object('equipment_id', p_equipment_id, 'kind', p_kind, 'amount', p_amount));
  return v_id;
end;
$$;

create or replace function public.update_equipment_cost(p_cost_id uuid, p_kind text, p_amount numeric, p_incurred_on date, p_note text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_old numeric;
begin
  if not private.has_any_role(array['OWNER']::public.app_role[]) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  if p_amount is null or p_amount < 0 then
    raise exception 'Amount cannot be negative' using errcode = '22023';
  end if;
  select amount into v_old from public.equipment_costs where id = p_cost_id for update;
  if not found then
    raise exception 'Cost not found' using errcode = 'P0002';
  end if;
  update public.equipment_costs
     set kind = p_kind, amount = p_amount, incurred_on = coalesce(p_incurred_on, incurred_on), note = nullif(btrim(p_note), '')
   where id = p_cost_id;
  insert into public.audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
  values (v_actor, 'equipment_cost_updated', 'equipment_costs', p_cost_id, jsonb_build_object('from', v_old, 'to', p_amount));
end;
$$;

create or replace function public.delete_equipment_cost(p_cost_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_row public.equipment_costs;
begin
  if not private.has_any_role(array['OWNER']::public.app_role[]) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  delete from public.equipment_costs where id = p_cost_id returning * into v_row;
  if not found then
    raise exception 'Cost not found' using errcode = 'P0002';
  end if;
  insert into public.audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
  values (v_actor, 'equipment_cost_deleted', 'equipment_costs', p_cost_id,
          jsonb_build_object('equipment_id', v_row.equipment_id, 'kind', v_row.kind, 'amount', v_row.amount));
end;
$$;

-- Revenue series: the repair_cost column now adds repair costs on issues and the equipment costs entered above.
create or replace function public.owner_revenue_series(p_grain text, p_periods integer default 12)
returns table (bucket date, revenue numeric, repair_cost numeric, payments integer)
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_step interval;
  v_now timestamp := (now() at time zone 'Asia/Kolkata');
begin
  if not private.has_any_role(array['OWNER']::public.app_role[]) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  if p_grain not in ('day', 'week', 'month', 'year') then
    raise exception 'Grain must be day, week, month or year' using errcode = '22023';
  end if;
  v_step := ('1 ' || p_grain)::interval;
  return query
  with b as (
    select generate_series(date_trunc(p_grain, v_now) - (greatest(p_periods, 1) - 1) * v_step, date_trunc(p_grain, v_now), v_step) as bk
  )
  select b.bk::date,
    coalesce((select sum(p.amount) from public.payments p
              where p.status = 'SUCCESS' and date_trunc(p_grain, p.paid_at at time zone 'Asia/Kolkata') = b.bk), 0),
    coalesce((select sum(i.repair_cost) from public.equipment_issues i
              where i.repair_cost is not null and i.resolved_at is not null
                and date_trunc(p_grain, i.resolved_at at time zone 'Asia/Kolkata') = b.bk), 0)
    + coalesce((select sum(c.amount) from public.equipment_costs c
                where date_trunc(p_grain, c.incurred_on::timestamp) = b.bk), 0),
    (select count(*) from public.payments p
      where p.status = 'SUCCESS' and date_trunc(p_grain, p.paid_at at time zone 'Asia/Kolkata') = b.bk)::integer
  from b order by b.bk;
end;
$$;

do $$
declare f text;
begin
  foreach f in array array['add_equipment_cost(uuid, text, numeric, date, text)', 'update_equipment_cost(uuid, text, numeric, date, text)', 'delete_equipment_cost(uuid)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated, service_role', f);
  end loop;
end $$;
