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

commit;
