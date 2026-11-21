-- Billing: bill settings and tax, PT plans and other services, invoices with fixed or % line discounts, part payments and dues,
-- opt-in automatic renewal and PT bills, due reports.
--
-- ONE NON-ADDITIVE CHANGE: public.payments.subscription_id loses its NOT NULL. A payment now belongs to a membership, an invoice,
-- or both (check payment_has_target). The composite FK to subscriptions(id, member_user_id) is untouched (a NULL simply skips it),
-- and a new composite FK ties (invoice_id, member_user_id) to invoices. Every existing row keeps its subscription_id.
--
-- Everything else is additive. sell_membership is unchanged; its start-a-membership logic is copied into private.start_membership
-- so invoices start memberships the same way. No payment gateway: ONLINE_GATEWAY is refused on invoice payments.
-- Writes to invoices only go through the functions below (SECURITY DEFINER, empty search_path, role checked inside, audit_logs).

-- 1) Settings (one row). Staff read; the owner edits every column except the invoice counter.
create table public.billing_settings (
  id smallint primary key default 1 check (id = 1),
  business_name text check (business_name is null or char_length(business_name) <= 120),
  billing_address text check (billing_address is null or char_length(billing_address) <= 500),
  gstin text check (gstin is null or gstin ~ '^[0-9A-Z]{15}$'),
  invoice_header text check (invoice_header is null or char_length(invoice_header) <= 500),
  invoice_footer text check (invoice_footer is null or char_length(invoice_footer) <= 500),
  invoice_prefix text not null default 'INV' check (invoice_prefix ~ '^[A-Z0-9]{1,10}$'),
  next_invoice_number integer not null default 1 check (next_invoice_number >= 1),
  tax_label text not null default 'GST' check (char_length(tax_label) between 1 and 30),
  tax_percent numeric(5,2) not null default 0 check (tax_percent >= 0 and tax_percent <= 50),
  prices_include_tax boolean not null default true,
  auto_renewal_invoices boolean not null default false,
  renewal_invoice_days_before integer not null default 7 check (renewal_invoice_days_before between 1 and 30),
  auto_pt_invoices boolean not null default false,
  updated_at timestamptz not null default now()
);
insert into public.billing_settings (id) values (1);
create trigger billing_settings_set_updated_at before update on public.billing_settings for each row execute function private.set_updated_at();
alter table public.billing_settings enable row level security;
create policy billing_settings_staff_read on public.billing_settings for select to authenticated
  using (private.has_any_role(array['OWNER', 'RECEPTIONIST']::public.app_role[]));
create policy billing_settings_owner_update on public.billing_settings for update to authenticated
  using (private.has_any_role(array['OWNER']::public.app_role[])) with check (private.has_any_role(array['OWNER']::public.app_role[]));
grant select on public.billing_settings to authenticated;
grant update (business_name, billing_address, gstin, invoice_header, invoice_footer, invoice_prefix, tax_label, tax_percent,
              prices_include_tax, auto_renewal_invoices, renewal_invoice_days_before, auto_pt_invoices)
  on public.billing_settings to authenticated;

-- 2) PT plans and other services. duration_days null = one-off.
create table public.service_plans (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('PERSONAL_TRAINING', 'SERVICE')),
  name text not null check (char_length(btrim(name)) between 1 and 80),
  description text check (description is null or char_length(description) <= 500),
  price numeric(12,2) not null check (price >= 0),
  duration_days integer check (duration_days is null or duration_days between 1 and 3650),
  is_active boolean not null default true,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger service_plans_set_updated_at before update on public.service_plans for each row execute function private.set_updated_at();
alter table public.service_plans enable row level security;
create policy service_plans_staff_read on public.service_plans for select to authenticated
  using (private.has_any_role(array['OWNER', 'RECEPTIONIST', 'TRAINER']::public.app_role[]));
create policy service_plans_owner_insert on public.service_plans for insert to authenticated
  with check (private.has_any_role(array['OWNER']::public.app_role[]));
create policy service_plans_owner_update on public.service_plans for update to authenticated
  using (private.has_any_role(array['OWNER']::public.app_role[])) with check (private.has_any_role(array['OWNER']::public.app_role[]));
grant select on public.service_plans to authenticated;
grant insert (kind, name, description, price, duration_days, is_active) on public.service_plans to authenticated;
grant update (kind, name, description, price, duration_days, is_active) on public.service_plans to authenticated;

-- 3) Invoices and their lines. Read: the member themself or staff. No direct writes.
create table public.invoices (
  id uuid primary key default gen_random_uuid(),
  invoice_number text not null unique,
  member_user_id uuid not null references auth.users (id) on delete restrict,
  status text not null default 'DUE' check (status in ('DUE', 'PAID', 'VOID')),
  source text not null default 'DESK' check (source in ('DESK', 'AUTO_RENEWAL', 'AUTO_PT')),
  issued_on date not null default ((now() at time zone 'Asia/Kolkata')::date),
  due_on date not null,
  subtotal numeric(12,2) not null default 0 check (subtotal >= 0),
  discount_amount numeric(12,2) not null default 0 check (discount_amount >= 0),
  taxable_amount numeric(12,2) not null default 0 check (taxable_amount >= 0),
  tax_label text not null,
  tax_percent numeric(5,2) not null,
  prices_include_tax boolean not null,
  tax_amount numeric(12,2) not null default 0 check (tax_amount >= 0),
  total numeric(12,2) not null default 0 check (total >= 0),
  amount_paid numeric(12,2) not null default 0,
  billing_snapshot jsonb not null default '{}'::jsonb check (jsonb_typeof(billing_snapshot) = 'object'),
  notes text check (notes is null or char_length(notes) <= 300),
  idempotency_key uuid not null unique,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  voided_at timestamptz,
  voided_by uuid references auth.users (id) on delete set null,
  void_reason text check (void_reason is null or char_length(void_reason) <= 300),
  constraint invoice_id_member_unique unique (id, member_user_id),
  constraint invoice_paid_range check (amount_paid >= 0 and amount_paid <= total),
  constraint invoice_paid_status check (status <> 'PAID' or amount_paid = total),
  constraint invoice_due_after_issue check (due_on >= issued_on)
);
create index invoices_member_idx on public.invoices (member_user_id, issued_on desc);
create index invoices_due_idx on public.invoices (due_on) where status = 'DUE';
alter table public.invoices enable row level security;
create policy invoices_read_own_or_staff on public.invoices for select to authenticated
  using (member_user_id = (select auth.uid()) or private.has_any_role(array['OWNER', 'RECEPTIONIST']::public.app_role[]));
grant select on public.invoices to authenticated;

create table public.invoice_lines (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references public.invoices (id) on delete restrict,
  position integer not null,
  line_kind text not null check (line_kind in ('MEMBERSHIP', 'PERSONAL_TRAINING', 'SERVICE', 'CUSTOM')),
  plan_id uuid references public.membership_plans (id) on delete restrict,
  service_plan_id uuid references public.service_plans (id) on delete restrict,
  subscription_id uuid references public.subscriptions (id) on delete restrict,
  trainer_client_id uuid references public.trainer_clients (id) on delete restrict,
  description text not null check (char_length(description) between 1 and 200),
  quantity integer not null default 1 check (quantity between 1 and 100),
  unit_price numeric(12,2) not null check (unit_price >= 0),
  discount_kind text check (discount_kind is null or discount_kind in ('FIXED', 'PERCENT')),
  discount_value numeric(12,2) not null default 0 check (discount_value >= 0),
  discount_amount numeric(12,2) not null default 0 check (discount_amount >= 0),
  amount numeric(12,2) not null check (amount >= 0),
  period_start date,
  period_end date,
  constraint invoice_line_discount_fits check (discount_amount <= quantity * unit_price and amount = quantity * unit_price - discount_amount),
  constraint invoice_line_percent check (discount_kind is distinct from 'PERCENT' or discount_value <= 100),
  constraint invoice_line_period check (period_end is null or (period_start is not null and period_end >= period_start)),
  constraint invoice_line_membership_plan check (line_kind <> 'MEMBERSHIP' or plan_id is not null),
  unique (invoice_id, position)
);
create index invoice_lines_invoice_idx on public.invoice_lines (invoice_id);
create index invoice_lines_trainer_client_idx on public.invoice_lines (trainer_client_id) where trainer_client_id is not null;
alter table public.invoice_lines enable row level security;
create policy invoice_lines_read_own_or_staff on public.invoice_lines for select to authenticated
  using (exists (select 1 from public.invoices i where i.id = invoice_id
                  and (i.member_user_id = (select auth.uid()) or private.has_any_role(array['OWNER', 'RECEPTIONIST']::public.app_role[]))));
grant select on public.invoice_lines to authenticated;

-- 4) Payments may now belong to an invoice (see header: the one non-additive change).
alter table public.payments add column invoice_id uuid;
alter table public.payments add constraint payment_invoice_member_fk
  foreign key (invoice_id, member_user_id) references public.invoices (id, member_user_id) on delete restrict;
alter table public.payments alter column subscription_id drop not null;
alter table public.payments add constraint payment_has_target check (subscription_id is not null or invoice_id is not null);
create index payments_invoice_idx on public.payments (invoice_id) where invoice_id is not null;

-- 5) Start a membership the way sell_membership does: today, or right after the member's current/scheduled ones.
create or replace function private.start_membership(p_member_id uuid, p_plan_id uuid, p_start_date date, p_discount numeric, p_notes text, p_actor uuid)
returns public.subscriptions
language plpgsql security definer set search_path = ''
as $$
declare
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
  v_latest_end date;
  v_start date;
  v_status public.subscription_status;
  v_sub public.subscriptions;
begin
  perform 1 from public.subscriptions where member_user_id = p_member_id for update;
  select max(end_date) into v_latest_end from public.subscriptions
   where member_user_id = p_member_id and status in ('ACTIVE', 'FROZEN', 'SCHEDULED');
  v_start := greatest(coalesce(p_start_date, v_today), v_today);
  if v_latest_end is not null then
    v_start := greatest(v_start, v_latest_end + 1);
  end if;
  v_status := case when v_start <= v_today then 'ACTIVE' else 'SCHEDULED' end;

  insert into public.subscriptions (member_user_id, plan_id, start_date, discount_amount, status, notes, created_by)
  values (p_member_id, p_plan_id, v_start, coalesce(p_discount, 0), v_status, nullif(btrim(p_notes), ''), p_actor)
  returning * into v_sub;

  insert into public.audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
  values (p_actor, case when v_latest_end is null then 'membership_sold' else 'membership_renewed' end, 'subscriptions', v_sub.id,
          jsonb_build_object('member', p_member_id, 'plan', p_plan_id, 'start', v_sub.start_date, 'end', v_sub.end_date, 'amount', v_sub.final_amount));
  insert into public.notifications (user_id, notification_type, title, body, data)
  values (p_member_id, 'membership', case when v_status = 'ACTIVE' then 'Your membership is active' else 'Your renewal is scheduled' end,
          v_sub.plan_name_snapshot || ' from ' || to_char(v_sub.start_date, 'DD Mon YYYY') || ' to ' || to_char(v_sub.end_date, 'DD Mon YYYY'),
          jsonb_build_object('subscription_id', v_sub.id));
  return v_sub;
end;
$$;

-- 6) Build an invoice. Prices come from the database, except CUSTOM lines (allowed only when p_allow_custom).
--    p_lines: [{kind, plan_id?, service_plan_id?, trainer_client_id?, description?, quantity?, unit_price? (CUSTOM only),
--               discount_kind? FIXED|PERCENT, discount_value?, period_start?}]
--    A MEMBERSHIP line starts the membership now, except on AUTO_RENEWAL bills where it starts on the first payment.
create or replace function private.issue_invoice(
  p_member_id uuid, p_lines jsonb, p_due_on date, p_notes text, p_key uuid, p_source text, p_actor uuid, p_allow_custom boolean
) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
  v_set public.billing_settings;
  v_existing uuid;
  v_inv uuid;
  v_number text;
  v_line jsonb;
  v_pos integer;
  v_kind text;
  v_desc text;
  v_qty integer;
  v_price numeric(12,2);
  v_gross numeric(12,2);
  v_dkind text;
  v_dval numeric(12,2);
  v_disc numeric(12,2);
  v_plan public.membership_plans;
  v_svc public.service_plans;
  v_tc public.trainer_clients;
  v_sub public.subscriptions;
  v_pstart date;
  v_pend date;
  v_subtotal numeric(12,2) := 0;
  v_discount numeric(12,2) := 0;
  v_net numeric(12,2);
  v_tax numeric(12,2);
  v_total numeric(12,2);
  v_member record;
begin
  if p_key is null then
    raise exception 'An idempotency key is required' using errcode = '22023';
  end if;
  -- The settings row lock serialises invoice numbering (gap-free) and makes the idempotency check race-free.
  select * into v_set from public.billing_settings where id = 1 for update;
  select id into v_existing from public.invoices where idempotency_key = p_key;
  if found then
    return v_existing;
  end if;

  select p.full_name, p.phone, p.email into v_member
    from public.profiles p
   where p.id = p_member_id
     and exists (select 1 from public.user_roles ur where ur.user_id = p_member_id and ur.role = 'MEMBER' and ur.status = 'ACTIVE');
  if not found then
    raise exception 'This person is not an active member' using errcode = '22023';
  end if;
  if p_lines is null or jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) = 0 or jsonb_array_length(p_lines) > 20 then
    raise exception 'A bill needs 1 to 20 items' using errcode = '22023';
  end if;
  if p_due_on is not null and p_due_on < v_today then
    raise exception 'The due date cannot be in the past' using errcode = '22023';
  end if;

  v_number := v_set.invoice_prefix || '-' || lpad(v_set.next_invoice_number::text, 5, '0');
  update public.billing_settings set next_invoice_number = next_invoice_number + 1 where id = 1;

  insert into public.invoices (invoice_number, member_user_id, source, issued_on, due_on, tax_label, tax_percent, prices_include_tax,
                               billing_snapshot, notes, idempotency_key, created_by)
  values (v_number, p_member_id, p_source, v_today, coalesce(p_due_on, v_today), v_set.tax_label, v_set.tax_percent, v_set.prices_include_tax,
          jsonb_build_object('business_name', v_set.business_name, 'billing_address', v_set.billing_address, 'gstin', v_set.gstin,
                             'invoice_header', v_set.invoice_header, 'invoice_footer', v_set.invoice_footer,
                             'member_name', v_member.full_name, 'member_phone', v_member.phone, 'member_email', v_member.email),
          nullif(btrim(p_notes), ''), p_key, p_actor)
  returning id into v_inv;

  v_pos := 0;
  for v_line in select value from jsonb_array_elements(p_lines) loop
    v_pos := v_pos + 1;
    v_kind := v_line ->> 'kind';
    v_qty := coalesce((v_line ->> 'quantity')::integer, 1);
    v_pstart := null; v_pend := null; v_plan := null; v_svc := null; v_tc := null; v_sub := null;
    if v_qty < 1 or v_qty > 100 then
      raise exception 'Quantity must be 1 to 100' using errcode = '22023';
    end if;

    if v_kind = 'MEMBERSHIP' then
      select * into v_plan from public.membership_plans where id = (v_line ->> 'plan_id')::uuid and is_active;
      if not found then
        raise exception 'That membership plan is not available' using errcode = '22023';
      end if;
      v_qty := 1;
      v_price := v_plan.price;
      v_desc := v_plan.name || ' (' || v_plan.duration_days || ' days)';
    elsif v_kind in ('PERSONAL_TRAINING', 'SERVICE') then
      if v_line ? 'service_plan_id' and v_line ->> 'service_plan_id' is not null then
        select * into v_svc from public.service_plans where id = (v_line ->> 'service_plan_id')::uuid and is_active and kind = v_kind;
        if not found then
          raise exception 'That plan or service is not available' using errcode = '22023';
        end if;
        v_price := v_svc.price;
        v_desc := v_svc.name;
        if v_svc.duration_days is not null then
          v_pstart := greatest(coalesce((v_line ->> 'period_start')::date, v_today), v_today);
          v_pend := v_pstart + (v_svc.duration_days * v_qty - 1);
        end if;
      end if;
      if v_line ? 'trainer_client_id' and v_line ->> 'trainer_client_id' is not null then
        if v_kind <> 'PERSONAL_TRAINING' then
          raise exception 'A trainer can only be linked to personal training' using errcode = '22023';
        end if;
        select * into v_tc from public.trainer_clients
         where id = (v_line ->> 'trainer_client_id')::uuid and member_user_id = p_member_id and status = 'ACTIVE';
        if not found then
          raise exception 'That trainer is not assigned to this member' using errcode = '22023';
        end if;
        if v_svc.id is null then
          -- Monthly PT fee set on the trainer assignment.
          if v_tc.monthly_fee <= 0 then
            raise exception 'This trainer assignment has no monthly fee' using errcode = '22023';
          end if;
          v_price := v_tc.monthly_fee;
          v_desc := 'Personal training with ' || coalesce((select full_name from public.profiles where id = v_tc.trainer_user_id), 'trainer');
          v_pstart := greatest(coalesce((v_line ->> 'period_start')::date, v_today), v_today);
          v_pend := (v_pstart + make_interval(months => v_qty))::date - 1;
        else
          v_desc := v_desc || ' with ' || coalesce((select full_name from public.profiles where id = v_tc.trainer_user_id), 'trainer');
        end if;
      end if;
      if v_svc.id is null and v_tc.id is null then
        raise exception 'Choose a plan or service' using errcode = '22023';
      end if;
    elsif v_kind = 'CUSTOM' then
      if not p_allow_custom then
        raise exception 'Only the owner can add a custom item' using errcode = '22023';
      end if;
      v_desc := nullif(btrim(v_line ->> 'description'), '');
      v_price := (v_line ->> 'unit_price')::numeric;
      if v_desc is null or v_price is null or v_price < 0 then
        raise exception 'A custom item needs a name and a price' using errcode = '22023';
      end if;
    else
      raise exception 'Unknown item type' using errcode = '22023';
    end if;

    v_gross := v_qty * v_price;
    v_dkind := nullif(v_line ->> 'discount_kind', '');
    v_dval := coalesce((v_line ->> 'discount_value')::numeric, 0);
    if v_dval < 0 then
      raise exception 'Discount cannot be negative' using errcode = '22023';
    end if;
    if v_dkind is null or v_dval = 0 then
      v_dkind := null; v_dval := 0; v_disc := 0;
    elsif v_dkind = 'FIXED' then
      v_disc := v_dval;
    elsif v_dkind = 'PERCENT' then
      if v_dval > 100 then
        raise exception 'A discount cannot be more than 100%%' using errcode = '22023';
      end if;
      v_disc := round(v_gross * v_dval / 100, 2);
    else
      raise exception 'Discount must be FIXED or PERCENT' using errcode = '22023';
    end if;
    if v_disc > v_gross then
      raise exception 'A discount cannot be more than the price' using errcode = '22023';
    end if;

    if v_kind = 'MEMBERSHIP' then
      if p_source = 'AUTO_RENEWAL' then
        v_pstart := (v_line ->> 'period_start')::date;
        v_pend := v_pstart + (v_plan.duration_days - 1);
      else
        v_sub := private.start_membership(p_member_id, v_plan.id, (v_line ->> 'period_start')::date, v_disc, 'Bill ' || v_number, p_actor);
        v_pstart := v_sub.start_date;
        v_pend := v_sub.end_date;
      end if;
    end if;

    insert into public.invoice_lines (invoice_id, position, line_kind, plan_id, service_plan_id, subscription_id, trainer_client_id, description,
                                      quantity, unit_price, discount_kind, discount_value, discount_amount, amount, period_start, period_end)
    values (v_inv, v_pos, v_kind, v_plan.id, v_svc.id, v_sub.id, v_tc.id, left(v_desc, 200),
            v_qty, v_price, v_dkind, v_dval, v_disc, v_gross - v_disc, v_pstart, v_pend);
    v_subtotal := v_subtotal + v_gross;
    v_discount := v_discount + v_disc;
  end loop;

  v_net := v_subtotal - v_discount;
  if v_set.prices_include_tax then
    v_total := v_net;
    v_tax := round(v_net - v_net / (1 + v_set.tax_percent / 100), 2);
  else
    v_tax := round(v_net * v_set.tax_percent / 100, 2);
    v_total := v_net + v_tax;
  end if;
  update public.invoices
     set subtotal = v_subtotal, discount_amount = v_discount, taxable_amount = v_total - v_tax, tax_amount = v_tax, total = v_total,
         status = case when v_total = 0 then 'PAID' else 'DUE' end
   where id = v_inv;

  insert into public.audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
  values (p_actor, 'invoice_created', 'invoices', v_inv,
          jsonb_build_object('number', v_number, 'member', p_member_id, 'source', p_source, 'total', v_total));
  return v_inv;
end;
$$;

-- 7) Apply a payment to an invoice (shared by the desk and create_invoice). Part payments are allowed.
create or replace function private.apply_invoice_payment(
  p_invoice_id uuid, p_amount numeric, p_method public.payment_method, p_reference text, p_key uuid, p_notes text, p_actor uuid
) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_inv public.invoices;
  v_line public.invoice_lines;
  v_sub public.subscriptions;
  v_sub_id uuid;
  v_pay uuid;
begin
  select * into v_inv from public.invoices where id = p_invoice_id for update;
  if not found then
    raise exception 'Bill not found' using errcode = 'P0002';
  end if;
  if p_key is null then
    raise exception 'An idempotency key is required' using errcode = '22023';
  end if;
  select id into v_pay from public.payments where idempotency_key = p_key;
  if found then
    if not exists (select 1 from public.payments where id = v_pay and invoice_id = p_invoice_id) then
      raise exception 'That payment key was already used' using errcode = '22023';
    end if;
    return v_pay;
  end if;
  if v_inv.status <> 'DUE' then
    raise exception 'This bill is not waiting for payment' using errcode = '22023';
  end if;
  if p_method is null or p_method = 'ONLINE_GATEWAY' then
    raise exception 'Choose cash, UPI, card, bank transfer or other' using errcode = '22023';
  end if;
  if p_amount is null or p_amount <= 0 or round(p_amount, 2) <> p_amount then
    raise exception 'Enter an amount more than zero' using errcode = '22023';
  end if;
  if v_inv.amount_paid + p_amount > v_inv.total then
    raise exception 'That is more than what is left to pay' using errcode = '22023';
  end if;

  -- A renewal bill made by the daily job starts its membership on the first payment.
  if v_inv.source = 'AUTO_RENEWAL' then
    for v_line in select * from public.invoice_lines where invoice_id = p_invoice_id and line_kind = 'MEMBERSHIP' and subscription_id is null for update loop
      v_sub := private.start_membership(v_inv.member_user_id, v_line.plan_id, v_line.period_start, v_line.discount_amount, 'Bill ' || v_inv.invoice_number, p_actor);
      update public.invoice_lines set subscription_id = v_sub.id, period_start = v_sub.start_date, period_end = v_sub.end_date where id = v_line.id;
    end loop;
  end if;

  select case when count(*) = 1 then min(subscription_id::text)::uuid end into v_sub_id
    from public.invoice_lines where invoice_id = p_invoice_id and line_kind = 'MEMBERSHIP' and subscription_id is not null;

  insert into public.payments (subscription_id, invoice_id, member_user_id, amount, payment_method, status, provider_reference, idempotency_key, recorded_by, paid_at, notes)
  values (v_sub_id, p_invoice_id, v_inv.member_user_id, p_amount, p_method, 'SUCCESS', nullif(btrim(p_reference), ''), p_key, p_actor, now(), nullif(btrim(p_notes), ''))
  returning id into v_pay;

  update public.invoices
     set amount_paid = amount_paid + p_amount,
         status = case when amount_paid + p_amount = total then 'PAID' else 'DUE' end
   where id = p_invoice_id;

  insert into public.audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
  values (p_actor, 'invoice_payment_recorded', 'invoices', p_invoice_id,
          jsonb_build_object('payment', v_pay, 'amount', p_amount, 'method', p_method, 'balance', v_inv.total - v_inv.amount_paid - p_amount));
  return v_pay;
end;
$$;

-- 8) Desk: create a bill (optionally with a payment now: {"amount", "method", "reference"}).
create or replace function public.create_invoice(
  p_member_id uuid, p_lines jsonb, p_due_on date, p_notes text, p_idempotency uuid, p_payment jsonb default null
) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_inv uuid;
  v_row public.invoices;
  v_amount numeric;
begin
  if not private.has_any_role(array['OWNER', 'RECEPTIONIST']::public.app_role[]) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  if exists (select 1 from public.invoices where idempotency_key = p_idempotency) then
    return (select id from public.invoices where idempotency_key = p_idempotency);
  end if;
  v_inv := private.issue_invoice(p_member_id, p_lines, p_due_on, p_notes, p_idempotency, 'DESK', v_actor,
                                 private.has_any_role(array['OWNER']::public.app_role[]));

  v_amount := nullif(p_payment ->> 'amount', '')::numeric;
  if p_payment is not null and coalesce(v_amount, 0) > 0 then
    perform private.apply_invoice_payment(v_inv, v_amount, (p_payment ->> 'method')::public.payment_method, p_payment ->> 'reference',
                                          p_idempotency, null, v_actor);
  end if;

  select * into v_row from public.invoices where id = v_inv;
  insert into public.notifications (user_id, notification_type, title, body, data)
  values (v_row.member_user_id, 'invoice',
          case when v_row.status = 'PAID' then 'Payment received' else 'You have a new bill' end,
          'Bill ' || v_row.invoice_number || ': ' || v_row.total || ' INR'
            || case when v_row.status = 'DUE' then '. Left to pay ' || (v_row.total - v_row.amount_paid) || ' INR by ' || to_char(v_row.due_on, 'DD Mon YYYY') || '.' else '.' end,
          jsonb_build_object('invoice_id', v_inv));
  return v_inv;
end;
$$;

-- 9) Desk: record a payment on a bill.
create or replace function public.record_invoice_payment(
  p_invoice_id uuid, p_amount numeric, p_method public.payment_method, p_reference text, p_idempotency uuid, p_notes text
) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_pay uuid;
  v_row public.invoices;
begin
  if not private.has_any_role(array['OWNER', 'RECEPTIONIST']::public.app_role[]) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  if exists (select 1 from public.payments where idempotency_key = p_idempotency and invoice_id = p_invoice_id) then
    return (select id from public.payments where idempotency_key = p_idempotency);
  end if;
  v_pay := private.apply_invoice_payment(p_invoice_id, p_amount, p_method, p_reference, p_idempotency, p_notes, v_actor);
  select * into v_row from public.invoices where id = p_invoice_id;
  insert into public.notifications (user_id, notification_type, title, body, data)
  values (v_row.member_user_id, 'invoice', 'Payment received',
          p_amount || ' INR paid on bill ' || v_row.invoice_number
            || case when v_row.status = 'DUE' then '. Left to pay ' || (v_row.total - v_row.amount_paid) || ' INR.' else '. Fully paid.' end,
          jsonb_build_object('invoice_id', p_invoice_id, 'payment_id', v_pay));
  return v_pay;
end;
$$;

-- 10) Owner: void an unpaid bill. Memberships it started are cancelled.
create or replace function public.void_invoice(p_invoice_id uuid, p_reason text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_inv public.invoices;
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
  v_sub_ids uuid[];
begin
  if not private.has_any_role(array['OWNER']::public.app_role[]) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  select * into v_inv from public.invoices where id = p_invoice_id for update;
  if not found then
    raise exception 'Bill not found' using errcode = 'P0002';
  end if;
  if v_inv.status <> 'DUE' or v_inv.amount_paid > 0 then
    raise exception 'Only an unpaid bill can be voided' using errcode = '22023';
  end if;
  select coalesce(array_agg(subscription_id), '{}') into v_sub_ids from public.invoice_lines where invoice_id = p_invoice_id and subscription_id is not null;
  update public.subscription_freezes set resumed_on = v_today, days_frozen = 0 where subscription_id = any (v_sub_ids) and resumed_on is null;
  update public.subscriptions set status = 'CANCELLED', notes = coalesce(notes || E'\n', '') || 'Cancelled: bill ' || v_inv.invoice_number || ' voided'
   where id = any (v_sub_ids) and status not in ('EXPIRED', 'CANCELLED');
  update public.invoices set status = 'VOID', voided_at = now(), voided_by = v_actor, void_reason = nullif(btrim(p_reason), '') where id = p_invoice_id;
  insert into public.audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
  values (v_actor, 'invoice_voided', 'invoices', p_invoice_id, jsonb_build_object('number', v_inv.invoice_number, 'reason', p_reason, 'subscriptions', v_sub_ids));
end;
$$;

-- 11) Reports. p_kind: PLAN (membership), PT, SERVICE (services and custom items) or null for all dues.
create or replace function public.staff_dues(p_kind text default null)
returns table (invoice_id uuid, invoice_number text, member_user_id uuid, member_name text, member_phone text, issued_on date, due_on date,
               total numeric, amount_paid numeric, balance numeric, kinds text[], days_overdue integer)
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
begin
  if not private.has_any_role(array['OWNER', 'RECEPTIONIST']::public.app_role[]) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  if p_kind is not null and p_kind not in ('PLAN', 'PT', 'SERVICE') then
    raise exception 'Unknown report' using errcode = '22023';
  end if;
  return query
  select i.id, i.invoice_number, i.member_user_id, p.full_name, p.phone, i.issued_on, i.due_on, i.total, i.amount_paid, i.total - i.amount_paid,
         array(select distinct l.line_kind from public.invoice_lines l where l.invoice_id = i.id order by 1),
         greatest(v_today - i.due_on, 0)
    from public.invoices i
    left join public.profiles p on p.id = i.member_user_id
   where i.status = 'DUE'
     and (p_kind is null or exists (
           select 1 from public.invoice_lines l where l.invoice_id = i.id
              and l.line_kind = any (case p_kind when 'PLAN' then array['MEMBERSHIP'] when 'PT' then array['PERSONAL_TRAINING'] else array['SERVICE', 'CUSTOM'] end)))
   order by i.due_on, i.invoice_number;
end;
$$;

create or replace function public.staff_renewals_due(p_days integer default 15)
returns table (subscription_id uuid, member_user_id uuid, member_name text, member_phone text, plan_name text, end_date date, days_left integer,
               renewal_invoice_id uuid, renewal_invoice_number text)
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
begin
  if not private.has_any_role(array['OWNER', 'RECEPTIONIST']::public.app_role[]) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  return query
  select s.id, s.member_user_id, p.full_name, p.phone, s.plan_name_snapshot, s.end_date, s.end_date - v_today, ri.id, ri.invoice_number
    from public.subscriptions s
    left join public.profiles p on p.id = s.member_user_id
    left join lateral (
      select i.id, i.invoice_number from public.invoices i
       where i.source = 'AUTO_RENEWAL' and i.status = 'DUE' and i.idempotency_key = md5('auto_renewal:' || s.id::text)::uuid
    ) ri on true
   where s.status in ('ACTIVE', 'FROZEN')
     and s.end_date between v_today and v_today + least(greatest(coalesce(p_days, 15), 1), 90)
     and not exists (select 1 from public.subscriptions n where n.member_user_id = s.member_user_id and n.status = 'SCHEDULED')
   order by s.end_date;
end;
$$;

-- 12) Daily job (service_role only). Both parts are off until the owner turns them on in billing settings.
create or replace function public.run_billing_jobs()
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
  v_set public.billing_settings;
  r record;
  v_inv uuid;
  v_row public.invoices;
  v_renewals integer := 0;
  v_pt integer := 0;
begin
  select * into v_set from public.billing_settings where id = 1;

  if v_set.auto_renewal_invoices then
    for r in
      select s.id, s.member_user_id, s.plan_id, s.end_date
        from public.subscriptions s
        join public.membership_plans mp on mp.id = s.plan_id and mp.is_active
       where s.status = 'ACTIVE' and s.end_date between v_today and v_today + v_set.renewal_invoice_days_before
         and not exists (select 1 from public.subscriptions n where n.member_user_id = s.member_user_id and n.status = 'SCHEDULED')
         and not exists (select 1 from public.invoices i where i.idempotency_key = md5('auto_renewal:' || s.id::text)::uuid)
         and exists (select 1 from public.user_roles ur where ur.user_id = s.member_user_id and ur.role = 'MEMBER' and ur.status = 'ACTIVE')
    loop
      v_inv := private.issue_invoice(r.member_user_id,
                 jsonb_build_array(jsonb_build_object('kind', 'MEMBERSHIP', 'plan_id', r.plan_id, 'period_start', r.end_date + 1)),
                 r.end_date, 'Renewal', md5('auto_renewal:' || r.id::text)::uuid, 'AUTO_RENEWAL', null, false);
      select * into v_row from public.invoices where id = v_inv;
      insert into public.notifications (user_id, notification_type, title, body, data)
      values (r.member_user_id, 'invoice', 'Your renewal bill is ready',
              'Bill ' || v_row.invoice_number || ': ' || v_row.total || ' INR. Pay at the front desk by ' || to_char(v_row.due_on, 'DD Mon YYYY') || ' to keep your membership going.',
              jsonb_build_object('invoice_id', v_inv));
      v_renewals := v_renewals + 1;
    end loop;
  end if;

  if v_set.auto_pt_invoices then
    -- Monthly PT fee on an active trainer assignment, when no live bill line already covers today.
    for r in
      select tc.id, tc.member_user_id
        from public.trainer_clients tc
       where tc.status = 'ACTIVE' and tc.monthly_fee > 0
         and exists (select 1 from public.user_roles ur where ur.user_id = tc.member_user_id and ur.role = 'MEMBER' and ur.status = 'ACTIVE')
         and not exists (select 1 from public.invoice_lines l join public.invoices i on i.id = l.invoice_id
                          where l.trainer_client_id = tc.id and i.status <> 'VOID' and l.period_start <= v_today and l.period_end >= v_today)
    loop
      v_inv := private.issue_invoice(r.member_user_id,
                 jsonb_build_array(jsonb_build_object('kind', 'PERSONAL_TRAINING', 'trainer_client_id', r.id, 'period_start', v_today)),
                 v_today + 7, 'Monthly personal training', md5('auto_pt:' || r.id::text || ':' || v_today::text)::uuid, 'AUTO_PT', null, false);
      select * into v_row from public.invoices where id = v_inv;
      insert into public.notifications (user_id, notification_type, title, body, data)
      values (r.member_user_id, 'invoice', 'Your personal training bill is ready',
              'Bill ' || v_row.invoice_number || ': ' || v_row.total || ' INR. Pay at the front desk by ' || to_char(v_row.due_on, 'DD Mon YYYY') || '.',
              jsonb_build_object('invoice_id', v_inv));
      v_pt := v_pt + 1;
    end loop;
  end if;

  return jsonb_build_object('renewal_invoices', v_renewals, 'pt_invoices', v_pt);
end;
$$;

do $$
declare f text;
begin
  foreach f in array array[
    'create_invoice(uuid, jsonb, date, text, uuid, jsonb)', 'record_invoice_payment(uuid, numeric, public.payment_method, text, uuid, text)',
    'void_invoice(uuid, text)', 'staff_dues(text)', 'staff_renewals_due(integer)'
  ] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated, service_role', f);
  end loop;
end $$;
revoke all on function public.run_billing_jobs() from public, anon, authenticated;
grant execute on function public.run_billing_jobs() to service_role;
revoke all on function private.start_membership(uuid, uuid, date, numeric, text, uuid) from public, anon, authenticated;
revoke all on function private.issue_invoice(uuid, jsonb, date, text, uuid, text, uuid, boolean) from public, anon, authenticated;
revoke all on function private.apply_invoice_payment(uuid, numeric, public.payment_method, text, uuid, text, uuid) from public, anon, authenticated;

-- Runs at 00:15 Indian time (18:45 UTC), after membership-daily.
select cron.schedule('billing-daily', '45 18 * * *', 'select public.run_billing_jobs()');
