-- Expenses that repeat every month (rent, internet, software). The owner turns it on for one expense; a daily job adds
-- the next ones on the same day of each month, with the same details.
-- No existing table or function is changed.
--
-- Undo: select cron.unschedule('recurring-expenses-daily'); drop function private.run_recurring_expenses();
--       drop function public.add_recurring_expense(text, numeric, date, text, public.payment_method);
--       drop function public.repeat_expense(uuid); drop function public.stop_recurring_expense(uuid);
--       drop table public.recurring_expenses;   (expenses already added stay)

create table public.recurring_expenses (
  id uuid primary key default gen_random_uuid(),
  category text not null check (char_length(btrim(category)) between 1 and 40),
  amount numeric not null check (amount > 0),
  note text check (note is null or char_length(note) <= 300),
  payment_method public.payment_method,
  -- The day of the month comes from here, so the 31st goes back to the 31st after a short month.
  start_on date not null,
  next_on date not null check (next_on > start_on),
  active boolean not null default true,
  -- The expenses of this series, the one it was started from first. A deleted one may still be listed.
  expense_ids uuid[] not null default '{}',
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index idx_recurring_expenses_next on public.recurring_expenses (next_on) where active;
create index idx_recurring_expenses_created_by on public.recurring_expenses (created_by);
alter table public.recurring_expenses enable row level security;
revoke all on public.recurring_expenses from public, anon, authenticated;
grant select on public.recurring_expenses to authenticated;
create policy recurring_expenses_owner_read on public.recurring_expenses for select to authenticated
  using ((select private.has_any_role(array['OWNER']::public.app_role[])));

-- The first monthly date after p_after, counted from p_start. A month without that day gives its last day.
create function private.next_monthly_date(p_start date, p_after date)
returns date language sql immutable set search_path = '' as $$
  select min(d)::date
    from (select (p_start + make_interval(months => k))::date as d
            from generate_series(1, greatest(1, (extract(year from age(p_after, p_start)) * 12 + extract(month from age(p_after, p_start)))::int + 2)) k) x
   where d > p_after and d > p_start;
$$;
revoke all on function private.next_monthly_date(date, date) from public, anon, authenticated;

-- Turns repeating on for one expense. Already on: the coming months take this expense's details, on the same day as before.
create function public.repeat_expense(p_expense_id uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := (select auth.uid());
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
  v_exp public.expenses;
  v_id uuid;
begin
  if not private.has_any_role(array['OWNER']::public.app_role[]) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  -- The lock makes a second tap wait and then find the series of the first.
  select * into v_exp from public.expenses where id = p_expense_id for update;
  if not found then
    raise exception 'Expense not found' using errcode = 'P0002';
  end if;
  if exists (select 1 from public.staff_salary_payments s where s.expense_id = p_expense_id) then
    raise exception 'This is a salary payment. It is paid from the salary page.' using errcode = '22023';
  end if;
  update public.recurring_expenses
     set category = v_exp.category, amount = v_exp.amount, note = v_exp.note, payment_method = v_exp.payment_method, updated_at = now()
   where active and p_expense_id = any (expense_ids)
  returning id into v_id;
  if v_id is null then
    insert into public.recurring_expenses (category, amount, note, payment_method, start_on, next_on, expense_ids, created_by)
    values (v_exp.category, v_exp.amount, v_exp.note, v_exp.payment_method, v_exp.incurred_on,
            private.next_monthly_date(v_exp.incurred_on, greatest(v_today, v_exp.incurred_on)), array[p_expense_id], v_actor)
    returning id into v_id;
  end if;
  insert into public.audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
  values (v_actor, 'recurring_expense_set', 'recurring_expenses', v_id, jsonb_build_object('category', v_exp.category, 'amount', v_exp.amount));
  return v_id;
end;
$$;

-- A new expense and its repeating together, so one never lands without the other. Gives back the expense.
create function public.add_recurring_expense(p_category text, p_amount numeric, p_incurred_on date default null,
  p_note text default null, p_method public.payment_method default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
begin
  -- Both check that the caller is the owner.
  v_id := public.add_expense(p_category, p_amount, p_incurred_on, p_note, p_method);
  perform public.repeat_expense(v_id);
  return v_id;
end;
$$;

-- No more months are added. Those already there stay.
create function public.stop_recurring_expense(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_row public.recurring_expenses;
begin
  if not private.has_any_role(array['OWNER']::public.app_role[]) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  update public.recurring_expenses set active = false, updated_at = now() where id = p_id and active returning * into v_row;
  if not found then
    return; -- already stopped
  end if;
  insert into public.audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
  values ((select auth.uid()), 'recurring_expense_stopped', 'recurring_expenses', p_id, jsonb_build_object('category', v_row.category, 'amount', v_row.amount));
end;
$$;

-- Adds what is due. The expense and the new next_on are saved together, so a second run the same day adds nothing,
-- and days the job missed are caught up.
create function private.run_recurring_expenses()
returns integer language plpgsql security definer set search_path = '' as $$
declare
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
  r public.recurring_expenses;
  v_id uuid;
  v_added integer := 0;
begin
  for r in select * from public.recurring_expenses where active and next_on <= v_today order by next_on for update loop
    while r.next_on <= v_today loop
      insert into public.expenses (category, amount, incurred_on, note, created_by, payment_method)
      values (r.category, r.amount, r.next_on, r.note, r.created_by, r.payment_method)
      returning id into v_id;
      insert into public.audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
      values (null, 'expense_added', 'expenses', v_id,
              jsonb_build_object('category', r.category, 'amount', r.amount, 'method', r.payment_method, 'recurring_id', r.id));
      r.expense_ids := r.expense_ids || v_id;
      r.next_on := private.next_monthly_date(r.start_on, r.next_on);
      v_added := v_added + 1;
    end loop;
    update public.recurring_expenses set next_on = r.next_on, expense_ids = r.expense_ids, updated_at = now() where id = r.id;
  end loop;
  return v_added;
end;
$$;

revoke all on function public.repeat_expense(uuid) from public, anon;
revoke all on function public.add_recurring_expense(text, numeric, date, text, public.payment_method) from public, anon;
revoke all on function public.stop_recurring_expense(uuid) from public, anon;
revoke all on function private.run_recurring_expenses() from public, anon, authenticated;
grant execute on function public.repeat_expense(uuid) to authenticated;
grant execute on function public.add_recurring_expense(text, numeric, date, text, public.payment_method) to authenticated;
grant execute on function public.stop_recurring_expense(uuid) to authenticated;

-- 00:10 in India.
select cron.schedule('recurring-expenses-daily', '40 18 * * *', 'select private.run_recurring_expenses()');
