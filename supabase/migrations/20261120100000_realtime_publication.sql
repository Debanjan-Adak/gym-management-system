-- Add every table the UI reads to the realtime publication. All have RLS on, which still decides what each user receives.
do $$
declare t text;
begin
  foreach t in array array['payments','payment_refunds','subscriptions','subscription_freezes','complaint_comments','equipment','equipment_issues','equipment_costs','expenses','registration_requests','training_appointments','trainer_clients','body_measurements','invoices','membership_plans','gym_closures','member_groups','member_group_members','fingerprint_enrollment_queue','devices','member_device_mappings','arrival_votes']
  loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;
