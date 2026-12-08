-- Apply after patch 11. Keep existing administrator-only write RLS.
begin;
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
commit;
