-- Bills: reopen a voided bill, and change the due date and note of an unpaid bill.
-- Owner only, like void_invoice. Nothing is deleted. Every change is written to audit_logs.

-- Reopen: undo a void. The bill goes back to DUE. Memberships that THIS void cancelled (found from the audit log
-- row and the "bill <number> voided" note) come back: EXPIRED if they already ended, SCHEDULED if they have not
-- started yet, otherwise ACTIVE. A membership the member cancelled for another reason is left alone.
create or replace function public.reopen_invoice(p_invoice_id uuid)
returns void
language plpgsql
security definer
set search_path to ''
as $function$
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
  if v_inv.status <> 'VOID' then
    raise exception 'Only a voided bill can be reopened' using errcode = '22023';
  end if;

  select coalesce(array_agg(l.subscription_id), '{}') into v_sub_ids
  from public.invoice_lines l
  join public.subscriptions s on s.id = l.subscription_id
  where l.invoice_id = p_invoice_id
    and s.status = 'CANCELLED'
    and s.notes like '%Cancelled: bill ' || v_inv.invoice_number || ' voided%';

  update public.subscriptions s
     set status = case when s.end_date < v_today then 'EXPIRED'::public.subscription_status
                       when s.start_date > v_today then 'SCHEDULED'::public.subscription_status
                       else 'ACTIVE'::public.subscription_status end,
         notes = coalesce(s.notes || E'\n', '') || 'Restored: bill ' || v_inv.invoice_number || ' reopened'
   where s.id = any (v_sub_ids);

  update public.invoices
     set status = 'DUE', voided_at = null, voided_by = null, void_reason = null
   where id = p_invoice_id;

  insert into public.audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
  values (v_actor, 'invoice_reopened', 'invoices', p_invoice_id,
          jsonb_build_object('number', v_inv.invoice_number, 'subscriptions', v_sub_ids));
end;
$function$;

-- Edit: due date and note of a bill that is not void and not fully paid.
create or replace function public.update_invoice_details(p_invoice_id uuid, p_due_on date, p_notes text)
returns void
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_actor uuid := (select auth.uid());
  v_inv public.invoices;
begin
  if not private.has_any_role(array['OWNER']::public.app_role[]) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  select * into v_inv from public.invoices where id = p_invoice_id for update;
  if not found then
    raise exception 'Bill not found' using errcode = 'P0002';
  end if;
  if v_inv.status <> 'DUE' then
    raise exception 'Only a bill that is still due can be edited' using errcode = '22023';
  end if;
  if p_due_on is null or p_due_on < v_inv.issued_on then
    raise exception 'The pay-by date cannot be before the bill date' using errcode = '22023';
  end if;
  if length(coalesce(p_notes, '')) > 300 then
    raise exception 'The note is too long' using errcode = '22023';
  end if;

  update public.invoices set due_on = p_due_on, notes = nullif(btrim(p_notes), '') where id = p_invoice_id;

  insert into public.audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
  values (v_actor, 'invoice_edited', 'invoices', p_invoice_id,
          jsonb_build_object('number', v_inv.invoice_number, 'due_on_before', v_inv.due_on, 'due_on', p_due_on,
                             'notes_before', v_inv.notes, 'notes', p_notes));
end;
$function$;

revoke all on function public.reopen_invoice(uuid) from public, anon;
revoke all on function public.update_invoice_details(uuid, date, text) from public, anon;
grant execute on function public.reopen_invoice(uuid) to authenticated;
grant execute on function public.update_invoice_details(uuid, date, text) to authenticated;
