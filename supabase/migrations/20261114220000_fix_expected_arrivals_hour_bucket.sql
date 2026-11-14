-- Fix: expected_arrivals() grouped by UTC hour, which is 30 minutes off Indian time (UTC+5:30), so a 5:00 pm
-- plan landed in the "4 pm" bucket. Group by the hour in Asia/Kolkata instead. Same signature and grants.
create or replace function public.expected_arrivals()
returns table (hour_start timestamptz, planned_count integer)
language sql
stable
security definer
set search_path = ''
as $$
  select date_trunc('hour', v.expected_at at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata' as hour_start,
         count(*)::integer as planned_count
    from public.arrival_votes v
   where v.arrival_date = (now() at time zone 'Asia/Kolkata')::date
     and v.status = 'PLANNED'
     and private.has_any_role(array['OWNER','RECEPTIONIST','TRAINER','MEMBER']::public.app_role[])
   group by 1
   order by 1;
$$;
