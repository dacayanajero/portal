-- Staging after patch 10: check trigger presence and existing transition rules.
do $$
begin
  if not exists(select 1 from pg_trigger where tgrelid='public.requests'::regclass and tgname='requests_sync_terminal_appointments' and tgenabled<>'D') then raise exception 'Missing sync trigger'; end if;
  if not exists(select 1 from pg_trigger where tgrelid='public.appointments'::regclass and tgname='appointments_guard_terminal_request' and tgenabled<>'D') then raise exception 'Missing terminal booking guard'; end if;
  if not public.appt_transition_ok('Checked In','Completed') or not public.appt_transition_ok('Pending Confirmation','Cancelled') or not public.appt_transition_ok('Scheduled','Cancelled') then raise exception 'Incompatible transition rules'; end if;
end $$;
-- Read-only historical reconciliation queue, no student names.
select r.reference_no,r.status as request_status,a.id as appointment_id,a.appt_date,a.status as appointment_status
from public.requests r join public.appointments a on a.request_id=r.id
where a.status in ('Pending Confirmation','Scheduled','Checked In')
and (r.status in ('Released','Rejected','Cancelled') or a.appt_date+a.end_time < timezone('Asia/Manila',now()))
order by a.appt_date;
