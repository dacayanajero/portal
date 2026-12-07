-- Only new terminal transitions are reconciled; historical records are not rewritten.
begin;
create or replace function public.portal_sync_terminal_request_appointment()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if new.status is not distinct from old.status then return new; end if;
  if new.status = 'Released' then
    -- Staff recorded actual handover. Complete an explicitly checked-in visit;
    -- cancel unused reservations without falsely recording attendance.
    update public.appointments set status='Completed', reason='Document handed over after check-in'
      where request_id=new.id and status='Checked In';
    update public.appointments set status='Cancelled', reason='Document released; appointment no longer needed'
      where request_id=new.id and status in ('Pending Confirmation','Scheduled');
  elsif new.status in ('Rejected','Cancelled') then
    -- Student cancellation of a checked-in appointment is intentionally denied
    -- by the existing appointment transition guard (transaction rolls back).
    update public.appointments set status='Cancelled', reason='Related document request is ' || lower(new.status::text)
      where request_id=new.id and status in ('Pending Confirmation','Scheduled','Checked In');
  end if;
  return new;
end $$;
revoke execute on function public.portal_sync_terminal_request_appointment() from public, anon, authenticated;
drop trigger if exists requests_sync_terminal_appointments on public.requests;
create trigger requests_sync_terminal_appointments after update of status on public.requests
for each row when (old.status is distinct from new.status and new.status in ('Released','Rejected','Cancelled'))
execute function public.portal_sync_terminal_request_appointment();

-- Prevent new appointments on terminal requests; hold a parent row lock so a
-- concurrent release/cancellation cannot leave a newly booked active appointment.
create or replace function public.portal_guard_terminal_appointment()
returns trigger language plpgsql security invoker set search_path = '' as $$
declare parent_status public.request_status;
begin
  select status into parent_status from public.requests where id=new.request_id for share;
  if not found or parent_status in ('Released','Rejected','Cancelled') then
    raise exception 'Cannot book an appointment for a closed document request';
  end if;
  return new;
end $$;
revoke execute on function public.portal_guard_terminal_appointment() from public, anon, authenticated;
drop trigger if exists appointments_guard_terminal_request on public.appointments;
create trigger appointments_guard_terminal_request before insert on public.appointments
for each row execute function public.portal_guard_terminal_appointment();
commit;
