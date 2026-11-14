-- Owner can permanently delete a complaint (its messages and votes go with it, via the existing cascade).
--
-- Why a function: complaints has no DELETE policy for anyone, so the app cannot delete rows directly.
-- The function checks the caller is an OWNER, removes the complaint, and writes an audit_logs entry that
-- records what was deleted (title, category, status, who sent it, how many messages) but not the text.
-- Additive only: no existing table, policy or trigger is changed.

create or replace function public.delete_complaint(p_complaint_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_c public.complaints%rowtype;
  v_comments integer;
begin
  if not private.has_any_role(array['OWNER']::public.app_role[]) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;

  select * into v_c from public.complaints where id = p_complaint_id for update;
  if not found then
    raise exception 'Complaint not found' using errcode = 'P0002';
  end if;

  select count(*) into v_comments from public.complaint_comments where complaint_id = p_complaint_id;

  delete from public.complaints where id = p_complaint_id;

  insert into public.audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
  values (v_actor, 'complaint_deleted', 'complaints', p_complaint_id,
          jsonb_build_object('title', v_c.title, 'category', v_c.category, 'status', v_c.status,
                             'visibility', v_c.visibility, 'created_by', v_c.created_by, 'messages_deleted', v_comments));
end;
$$;

revoke all on function public.delete_complaint(uuid) from public, anon;
grant execute on function public.delete_complaint(uuid) to authenticated;

-- Rollback (if ever needed):  drop function public.delete_complaint(uuid);
