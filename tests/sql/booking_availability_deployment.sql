-- Run after the recovery installer (or patches 11 and 12) in SQL Editor.
-- No appointment, request, or account rows are created or changed.
begin read only;

do $verify$
begin
  if to_regprocedure('public.appointment_full_intervals(date,date)') is null
     or to_regprocedure('public.portal_validate_appointment_policy()') is null
     or to_regprocedure('public.check_slot(date,time,time,uuid)') is null then
    raise exception 'Booking database deployment incomplete: apply patches 11 and 12';
  end if;
  if not has_function_privilege('authenticated','public.appointment_full_intervals(date,date)','EXECUTE')
     or has_function_privilege('anon','public.appointment_full_intervals(date,date)','EXECUTE')
     or has_function_privilege('authenticated','public.check_slot(date,time,time,uuid)','EXECUTE')
     or has_function_privilege('anon','public.check_slot(date,time,time,uuid)','EXECUTE') then
    raise exception 'Unexpected booking function permissions';
  end if;
  if not exists (select 1 from pg_trigger where tgrelid='public.app_settings'::regclass
                 and tgname='appointment_policy_validate' and tgenabled in ('O','A') and not tgisinternal)
     or position('lunch_start' in pg_get_functiondef(to_regprocedure('public.check_slot(date,time,time,uuid)'))) = 0 then
    raise exception 'Booking policy or lunch validation not installed';
  end if;
end
$verify$;

-- Simulate an authenticated SQL session solely to exercise the aggregate RPC.
-- The synthetic subject is not an account and the session ends with ROLLBACK.
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000001","role":"authenticated"}',true);

do $smoke$
declare
  first_day date := timezone('Asia/Manila', now())::date;
  invalid_range_rejected boolean := false;
begin
  if auth.uid() is distinct from '00000000-0000-4000-8000-000000000001'::uuid then
    raise exception 'Test authentication context unavailable';
  end if;
  if exists (
    select 1 from public.appointment_full_intervals(first_day,first_day+6) a
    where a.appt_date is null or a.appt_date not between first_day and first_day+6
       or a.start_time is null or a.end_time is null or a.start_time >= a.end_time
  ) then
    raise exception 'Availability RPC returned invalid intervals';
  end if;
  begin
    perform 1 from public.appointment_full_intervals(first_day,first_day+32);
  exception when raise_exception then
    if sqlerrm <> 'Choose an availability range of at most 32 days' then raise; end if;
    invalid_range_rejected := true;
  end;
  if not invalid_range_rejected then raise exception 'Availability range limit not enforced'; end if;
end
$smoke$;
reset role;
select 'Booking database contract and authenticated SQL RPC smoke check passed' as result;
rollback;

-- This checks the SQL contract, not the PostgREST cache or browser.
-- Complete the signed-in browser test in DEFENSE-DYNAMIC-POLICY.md.
