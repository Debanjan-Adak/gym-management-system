-- Atomic per-user daily quota for AI calls. The edge functions call it with the service role only.
-- Takes one slot (inserts a log row) when the user is under the limit; returns false when they are not.
create or replace function public.take_ai_quota(p_user uuid, p_feature public.ai_feature_type, p_limit integer)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_since timestamptz := (((now() at time zone 'Asia/Kolkata')::date)::text || ' 00:00:00+05:30')::timestamptz;
  v_used integer;
begin
  if p_user is null or p_limit is null or p_limit < 1 then
    return false;
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_user::text || ':' || p_feature::text, 0));
  select count(*) into v_used from public.ai_generation_logs
    where requested_by = p_user and feature_type = p_feature and created_at >= v_since;
  if v_used >= p_limit then
    return false;
  end if;
  insert into public.ai_generation_logs (requested_by, feature_type, model_name, status, completed_at)
    values (p_user, p_feature, 'quota', 'COMPLETED', now());
  return true;
end;
$$;

revoke all on function public.take_ai_quota(uuid, public.ai_feature_type, integer) from public, anon, authenticated;
grant execute on function public.take_ai_quota(uuid, public.ai_feature_type, integer) to service_role;
