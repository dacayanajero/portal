-- Recovery installer for PR #46 deployments missing patches 11 and/or 12.
-- Source: portal_patch_11_lunch_validation.sql and the updated
-- portal_patch_12_dynamic_appointment_policy.sql at PR #46.
-- Review and test on staging before running in Supabase SQL Editor.
-- This is an alternative to running patches 11 and 12 separately, not a new
-- scheduling policy. Do not run over newer appointment migrations without review.
-- Existing appointment/request records and existing capacity are not changed.
-- Existing lunch settings are preserved; defaults are inserted only if absent.
begin;

CREATE OR REPLACE FUNCTION public.check_slot(d date, s time without time zone, e time without time zone, self_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  op_start time := (public.setting('operating_start') #>> '{}')::time;
  op_end   time := (public.setting('operating_end')   #>> '{}')::time;
  latest   time := (public.setting('latest_start')    #>> '{}')::time;
  cap      int  := (public.setting('appointment_capacity') #>> '{}')::int;
  lunch_start time := coalesce((public.setting('lunch_start') #>> '{}')::time, time '12:00');
  lunch_end time := coalesce((public.setting('lunch_end') #>> '{}')::time, time '13:00');
  peak_existing int;
begin
  if d is null or s is null or e is null or e - s <> interval '1 hour' then
    raise exception 'Choose a one-hour appointment';
  end if;
  if cap is null or cap < 1 then
    raise exception 'Appointment booking is unavailable';
  end if;
  if not coalesce(public.setting('operating_days') @> to_jsonb(extract(isodow from d)::int),false) then
    raise exception 'Appointments are not available on that day';
  end if;
  if exists (select 1 from public.closed_dates where closed_date = d) then
    raise exception 'The office is closed on that date';
  end if;
  if op_start is null or op_end is null or latest is null or s < op_start or s > latest or e > op_end then
    raise exception 'Choose a time within office hours (% to %)', op_start, op_end;
  end if;
  if lunch_start > lunch_end then raise exception 'Invalid lunch break configuration'; end if;
  if lunch_start < lunch_end and s < lunch_end and e > lunch_start then
    raise exception 'Appointments are unavailable during the lunch break (% to %)', lunch_start, lunch_end;
  end if;
  if (d + s) <= timezone('Asia/Manila', now()) then
    raise exception 'Choose a future time';
  end if;
  -- All starts on the same Manila office date compete for the same capacity.
  perform pg_advisory_xact_lock(721046, d - date '2000-01-01');

  -- Occupancy rises only at a start. Equal end/start times are adjacent.
  with bookings as (
    select a.start_time, a.end_time
    from public.appointments a
    where a.appt_date = d
      and a.status in ('Pending Confirmation', 'Scheduled', 'Checked In')
      and a.id is distinct from self_id
      and a.start_time < e and a.end_time > s
  ), starts as (
    select s as at_time
    union
    select start_time from bookings where start_time > s
  )
  select max((select count(*) from bookings o
              where o.start_time <= starts.at_time and o.end_time > starts.at_time))
  into peak_existing from starts;

  if peak_existing >= cap then
    raise exception 'That time slot is already full';
  end if;
end
$function$;

revoke execute on function public.check_slot(date,time,time,uuid) from public, anon, authenticated;

-- Apply after patch 11. Keep existing administrator-only write RLS.

insert into public.app_settings(key,value) values ('lunch_start','"12:00"'::jsonb),('lunch_end','"13:00"'::jsonb)
on conflict(key) do nothing;
-- Enforce well-formed values and a fixed one-hour duration; opening/closing
-- consistency is checked below by a deferred trigger at transaction end.
create or replace function public.portal_validate_appointment_policy()
returns trigger language plpgsql security invoker set search_path='' as $$
declare
  os time; oe time; ls time; bs time; be time; days jsonb; cap integer; slot integer; day jsonb;
begin
  select (value #>> '{}')::time into os from public.app_settings where key='operating_start';
  select (value #>> '{}')::time into oe from public.app_settings where key='operating_end';
  select (value #>> '{}')::time into ls from public.app_settings where key='latest_start';
  select (value #>> '{}')::time into bs from public.app_settings where key='lunch_start';
  select (value #>> '{}')::time into be from public.app_settings where key='lunch_end';
  select value into days from public.app_settings where key='operating_days';
  select (value #>> '{}')::integer into cap from public.app_settings where key='appointment_capacity';
  select (value #>> '{}')::integer into slot from public.app_settings where key='slot_minutes';
  if os is null or oe is null or ls is null or bs is null or be is null or os>ls or ls>=oe or oe-ls<interval '1 hour' or bs>be
     or cap is null or cap<1 or slot is distinct from 60 or days is null or jsonb_typeof(days)<>'array' then
    raise exception 'Invalid appointment policy';
  end if;
  if jsonb_array_length(days)=0 then raise exception 'Select at least one operating day'; end if;
  for day in select * from jsonb_array_elements(days) loop
    if jsonb_typeof(day)<>'number' or day #>> '{}' !~ '^[1-7]$' then raise exception 'Invalid ISO operating day'; end if;
  end loop;
  -- Browser settings are minute precision; reject seconds to avoid divergent interpretation.
  if exists(select 1 from public.app_settings where key in ('operating_start','operating_end','latest_start','lunch_start','lunch_end') and (jsonb_typeof(value)<>'string' or value #>> '{}' !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$')) then raise exception 'Use HH:MM time values'; end if;
  return null;
end $$;
revoke execute on function public.portal_validate_appointment_policy() from public,anon,authenticated;
drop trigger if exists appointment_policy_validate on public.app_settings;
create constraint trigger appointment_policy_validate after insert or update or delete on public.app_settings
deferrable initially deferred for each row execute function public.portal_validate_appointment_policy();
-- Public scheduling metadata only: saturated intervals across ALL services.
-- Do not return appointment IDs, student identities, or request details.
create or replace function public.appointment_full_intervals(range_start date, range_end date)
returns table(appt_date date, start_time time, end_time time)
language plpgsql security definer set search_path='' as $$
declare cap integer;
begin
  if auth.uid() is null then raise exception 'Sign in to view availability'; end if;
  if range_start is null or range_end is null or range_end < range_start or range_end-range_start > 31 then
    raise exception 'Choose an availability range of at most 32 days';
  end if;
  cap := (public.setting('appointment_capacity') #>> '{}')::integer;
  if cap is null or cap < 1 then raise exception 'Appointment availability is unavailable'; end if;
  return query
  with events as (
    select a.appt_date as day, a.start_time as at_time, 1 as delta
    from public.appointments a where a.appt_date between range_start and range_end
      and a.status in ('Pending Confirmation','Scheduled','Checked In')
    union all
    select a.appt_date, a.end_time, -1
    from public.appointments a where a.appt_date between range_start and range_end
      and a.status in ('Pending Confirmation','Scheduled','Checked In')
  ), totals as (
    select day, at_time, sum(delta) as delta from events group by day, at_time
  ), intervals as (
    select day, at_time, lead(at_time) over(partition by day order by at_time) as until_time,
      sum(delta) over(partition by day order by at_time) as occupied
    from totals
  ), full_ranges as (
    select day, at_time, until_time from intervals where occupied >= cap and until_time > at_time
  ), marked as (
    select *, case when lag(until_time) over(partition by day order by at_time)=at_time then 0 else 1 end as new_group
    from full_ranges
  ), grouped as (
    select *, sum(new_group) over(partition by day order by at_time) as range_group from marked
  )
  select day, min(at_time), max(until_time) from grouped
  group by day, range_group order by day, min(at_time);
end $$;
revoke execute on function public.appointment_full_intervals(date,date) from public,anon;
grant execute on function public.appointment_full_intervals(date,date) to authenticated;
notify pgrst, 'reload schema';

-- Fail the entire installation if the expected database contract is incomplete.
do $verify$
begin
  if to_regprocedure('public.appointment_full_intervals(date,date)') is null
     or to_regprocedure('public.portal_validate_appointment_policy()') is null
     or to_regprocedure('public.check_slot(date,time,time,uuid)') is null then
    raise exception 'Required booking functions are missing';
  end if;
  if not has_function_privilege('authenticated','public.appointment_full_intervals(date,date)','EXECUTE')
     or has_function_privilege('anon','public.appointment_full_intervals(date,date)','EXECUTE')
     or has_function_privilege('authenticated','public.check_slot(date,time,time,uuid)','EXECUTE')
     or has_function_privilege('anon','public.check_slot(date,time,time,uuid)','EXECUTE') then
    raise exception 'Unexpected booking function permissions';
  end if;
  if not exists (select 1 from pg_trigger where tgrelid='public.app_settings'::regclass
                 and tgname='appointment_policy_validate' and tgenabled in ('O','A') and not tgisinternal) then
    raise exception 'Appointment policy validation trigger missing or disabled';
  end if;
end
$verify$;

commit;
