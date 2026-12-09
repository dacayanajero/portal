-- READ ONLY. Run as authorized database owner; no student-identifying rows.
-- Compare with the staff report using the same inclusive Manila dates, All
-- Services, All Statuses, All Programs. Edit dates in the CTE as needed.
with period as (select date '2026-11-04' as first_day,date '2026-12-15' as last_day)
select
 (select count(*) from public.requests r,period p where (r.created_at at time zone 'Asia/Manila')::date between p.first_day and p.last_day and r.created_at<=now()) as submitted,
 (select count(*) from public.requests r,period p where r.status='Pending Review' and (r.created_at at time zone 'Asia/Manila')::date between p.first_day and p.last_day and r.created_at<=now()) as pending,
 (select count(*) from public.appointments a,period p where a.appt_date between p.first_day and p.last_day) as appointments,
 (select count(*) from public.requests r,period p where r.status='Released' and r.released_by is not null and r.release->>'requestId'=r.reference_no and r.release->>'reference'='REL-'||r.reference_no and r.release->>'documentType'=r.document_type and r.release->>'timestamp' is not null and (r.release->>'timestamp')::timestamptz=r.released_at and (r.released_at at time zone 'Asia/Manila')::date between p.first_day and p.last_day and r.released_at<=now()) as recorded_releases;
select status,count(*) from public.requests group by status order by status;
select status,count(*) from public.appointments group by status order by status;
select status,count(*) from public.support_tickets group by status order by status;
select count(*) as messages from public.support_messages;
select count(*) filter(where prosecdef and has_function_privilege('anon',oid,'EXECUTE')) as anon_definer,
 count(*) filter(where prosecdef and has_function_privilege('authenticated',oid,'EXECUTE')) as authenticated_definer,
 count(*) filter(where prorettype='trigger'::regtype and (has_function_privilege('anon',oid,'EXECUTE') or has_function_privilege('authenticated',oid,'EXECUTE'))) as exposed_trigger_functions
from pg_proc where pronamespace='public'::regnamespace;
select count(*) as authenticated_truncate_tables from pg_class where relnamespace='public'::regnamespace and relkind='r' and has_table_privilege('authenticated',oid,'TRUNCATE');
