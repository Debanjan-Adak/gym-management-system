-- Repeating expenses can also be weekly. Extends 20270102100000_recurring_expenses; series already on stay monthly.
-- Only the functions made in that migration change, and calls without p_every work as before.
--
-- Undo: stop or delete weekly series first; drop function public.repeat_expense(uuid, text);
--       drop function public.add_recurring_expense(text, numeric, date, text, public.payment_method, text);
--       recreate those two and private.run_recurring_expenses() from 20270102100000;
--       drop function private.next_repeat_date(date, date, text); alter table public.recurring_expenses drop column every;

alter table public.recurring_expenses add column every text not null default 'MONTH' check (every in ('WEEK', 'MONTH'));

-- The first date of the series after p_after, counted from p_start.
create function private.next_repeat_date(p_start date, p_after date, p_every text)
returns date language sql immutable set search_path = '' as $$
  select case p_every
    when 'WEEK' then p_start + 7 * (greatest(p_after - p_start, 0) / 7 + 1)
    else private.next_monthly_date(p_start, p_after)
  end;
$$;
revoke all on function private.next_repeat_date(date, date, text) from public, anon, authenticated;

-- Turns repeating on for one expense. Already on: the coming ones take this expense's details, on the same day as before.
-- p_every left out keeps how often it repeats (a new series is monthly). A changed p_every counts from this expense's date.
drop function public.repeat_expense(uuid);
create function public.repeat_expense(p_expense_id uuid, p_every text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := (select auth.uid());
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
  v_exp public.expenses;
  v_row public.recurring_expenses;
  v_every text;
begin
  if not private.has_any_role(array['OWNER']::public.app_role[]) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  if p_every is not null and p_every not in ('WEEK', 'MONTH') then
    raise exception 'Pick every week or every month' using errcode = '22023';
  end if;
  -- The lock makes a second tap wait and then find the series of the first.
  select * into v_exp from public.expenses where id = p_expense_id for update;
  if not found then
    raise exception 'Expense not found' using errcode = 'P0002';
  end if;
  if exists (select 1 from public.staff_salary_payments s where s.expense_id = p_expense_id) then
    raise exception 'This is a salary payment. It is paid from the salary page.' using errcode = '22023';
  end if;
  select * into v_row from public.recurring_expenses where active and p_expense_id = any (expense_ids) for update;
  v_every := coalesce(p_every, v_row.every, 'MONTH');
  if v_row.id is null then
    insert into public.recurring_expenses (category, amount, note, payment_method, every, start_on, next_on, expense_ids, created_by)
    values (v_exp.category, v_exp.amount, v_exp.note, v_exp.payment_method, v_every, v_exp.incurred_on,
            private.next_repeat_date(v_exp.incurred_on, greatest(v_today, v_exp.incurred_on), v_every), array[p_expense_id], v_actor)
    returning * into v_row;
  else
    update public.recurring_expenses
       set category = v_exp.category, amount = v_exp.amount, note = v_exp.note, payment_method = v_exp.payment_method, updated_at = now(),
           every = v_every,
           start_on = case when v_every = v_row.every then v_row.start_on else v_exp.incurred_on end,
           next_on = case when v_every = v_row.every then v_row.next_on
                          else private.next_repeat_date(v_exp.incurred_on, greatest(v_today, v_exp.incurred_on), v_every) end
     where id = v_row.id;
  end if;
  insert into public.audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
  values (v_actor, 'recurring_expense_set', 'recurring_expenses', v_row.id,
          jsonb_build_object('category', v_exp.category, 'amount', v_exp.amount, 'every', v_every));
  return v_row.id;
end;
$$;

-- A new expense and its repeating together, so one never lands without the other. Gives back the expense.
drop function public.add_recurring_expense(text, numeric, date, text, public.payment_method);
create function public.add_recurring_expense(p_category text, p_amount numeric, p_incurred_on date default null,
  p_note text default null, p_method public.payment_method default null, p_every text default 'MONTH')
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
begin
  -- Both check that the caller is the owner.
  v_id := public.add_expense(p_category, p_amount, p_incurred_on, p_note, p_method);
  perform public.repeat_expense(v_id, p_every);
  return v_id;
end;
$$;

-- As before, with the next date taken from how often the series repeats.
create or replace function private.run_recurring_expenses()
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
      r.next_on := private.next_repeat_date(r.start_on, r.next_on, r.every);
      v_added := v_added + 1;
    end loop;
    update public.recurring_expenses set next_on = r.next_on, expense_ids = r.expense_ids, updated_at = now() where id = r.id;
  end loop;
  return v_added;
end;
$$;

revoke all on function public.repeat_expense(uuid, text) from public, anon;
revoke all on function public.add_recurring_expense(text, numeric, date, text, public.payment_method, text) from public, anon;
revoke all on function private.run_recurring_expenses() from public, anon, authenticated;
grant execute on function public.repeat_expense(uuid, text) to authenticated;
grant execute on function public.add_recurring_expense(text, numeric, date, text, public.payment_method, text) to authenticated;
