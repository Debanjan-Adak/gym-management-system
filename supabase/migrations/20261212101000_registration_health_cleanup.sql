-- The sign-up health answers sit in registration_requests.form_data.health until the member is provisioned, and the
-- front desk can read registration requests. Keep them there no longer than needed:
--   * after they are copied into member_health_profiles (provisioning), remove them from the request;
--   * when a request is rejected, remove them.

create or replace function private.copy_registration_health()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_health jsonb := new.form_data -> 'health';
begin
  if new.registration_type <> 'MEMBER' or v_health is null or jsonb_typeof(v_health) <> 'object' then return new; end if;
  begin
    if not exists (select 1 from public.member_health_profiles where user_id = new.auth_user_id) then
      perform private.upsert_health_profile(
        new.auth_user_id,
        -- No declaration ticked: consent_at stays null and the not-null check refuses the row.
        (v_health - private.health_staff_only_keys())
          || jsonb_build_object('consent_at', case when v_health ->> 'consent' = 'true' then new.submitted_at end),
        new.auth_user_id
      );
    end if;
    update public.registration_requests set form_data = form_data - 'health' where id = new.id;
  exception when others then
    raise warning 'copy registration health failed for request %: %', new.id, sqlerrm;
  end;
  return new;
end;
$$;

create function private.drop_rejected_registration_health()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  new.form_data := new.form_data - 'health';
  return new;
end;
$$;
revoke all on function private.drop_rejected_registration_health() from public, anon, authenticated;
create trigger drop_rejected_registration_health
  before update of status on public.registration_requests
  for each row when (new.status = 'REJECTED' and old.status is distinct from new.status)
  execute function private.drop_rejected_registration_health();
