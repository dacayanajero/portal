-- Patch 13: fixed 150-place booking and duplicate academic requirements.
-- Apply only after patches 10–12 / PR #47 recovery on a staging database first.
-- Existing request and appointment rows are not rewritten or deleted.
begin;
lock table public.requests, public.appointments in share row exclusive mode;
-- Require lifecycle and dynamic-policy prerequisites, not just a merged PR.
do $$ begin
 if not exists(select 1 from pg_trigger where tgrelid='public.requests'::regclass and tgname='requests_sync_terminal_appointments' and tgenabled<>'D')
 or not exists(select 1 from pg_trigger where tgrelid='public.appointments'::regclass and tgname='appointments_guard_terminal_request' and tgenabled<>'D')
 or not exists(select 1 from pg_trigger where tgrelid='public.app_settings'::regclass and tgname='appointment_policy_validate' and tgenabled<>'D') then
  raise exception 'Apply and verify patch 10 and PR #47 booking recovery before patch 13';
 end if;
end $$;

create or replace function public.appointment_fixed_slots()
returns table(start_time time, end_time time, capacity integer)
language sql immutable set search_path='' as $$
  select * from (values
    (time '08:00',time '09:00',19),(time '09:00',time '10:00',19),
    (time '10:00',time '11:00',19),(time '11:00',time '12:00',18),
    (time '13:00',time '14:00',19),(time '14:00',time '15:00',19),
    (time '15:00',time '16:00',19),(time '16:00',time '17:00',18)
  ) s(start_time,end_time,capacity)
$$;
revoke execute on function public.appointment_fixed_slots() from public,anon,authenticated;

-- Keep the dynamic operating days/closures; fixed office hours are an explicit policy.
-- Fail rather than silently changing an independently modified office schedule.
do $$ begin
  if public.setting('operating_start') is distinct from '"08:00"'::jsonb
  or public.setting('operating_end') is distinct from '"17:00"'::jsonb
  or public.setting('latest_start') is distinct from '"16:00"'::jsonb
  or public.setting('lunch_start') is distinct from '"12:00"'::jsonb
  or public.setting('lunch_end') is distinct from '"13:00"'::jsonb
  or public.setting('slot_minutes') is distinct from '60'::jsonb then
    raise exception 'Review current office hours before installing fixed capacity';
  end if;
end $$;
insert into public.app_settings(key,value) values ('appointment_daily_capacity','150'::jsonb)
on conflict(key) do update set value=excluded.value;
-- Legacy consumers may use this as a nominal upper bound only.
update public.app_settings set value='19'::jsonb where key='appointment_capacity';
create or replace function public.portal_validate_fixed_capacity()
returns trigger language plpgsql set search_path='' as $$
begin
 if (select value from public.app_settings where key='appointment_daily_capacity') is distinct from '150'::jsonb
 or (select value from public.app_settings where key='appointment_capacity') is distinct from '19'::jsonb
 or (select value from public.app_settings where key='operating_start') is distinct from '"08:00"'::jsonb
 or (select value from public.app_settings where key='operating_end') is distinct from '"17:00"'::jsonb
 or (select value from public.app_settings where key='latest_start') is distinct from '"16:00"'::jsonb
 or (select value from public.app_settings where key='lunch_start') is distinct from '"12:00"'::jsonb
 or (select value from public.app_settings where key='lunch_end') is distinct from '"13:00"'::jsonb
 or (select value from public.app_settings where key='slot_minutes') is distinct from '60'::jsonb then
   raise exception 'Fixed capacity requires the approved eight-slot office timetable';
 end if;
 return null;
end $$;
revoke execute on function public.portal_validate_fixed_capacity() from public,anon,authenticated;
drop trigger if exists appointment_fixed_policy_validate on public.app_settings;
create constraint trigger appointment_fixed_policy_validate after insert or update or delete on public.app_settings
deferrable initially deferred for each row execute function public.portal_validate_fixed_capacity();

-- All services share the same calendar. Completed/No Show consume their original
-- quota; cancellation releases it. Legacy off-grid bookings count against EVERY
-- overlapping fixed interval (conservative) and once against daily quota.
create or replace function public.check_slot(d date,s time,e time,self_id uuid)
returns void language plpgsql security definer set search_path='' as $$
declare cap integer; taken integer; day_taken integer;
begin
  select f.capacity into cap from public.appointment_fixed_slots() f where f.start_time=s and f.end_time=e;
  if d is null or cap is null then raise exception 'Choose a fixed one-hour appointment slot'; end if;
  if not coalesce(public.setting('operating_days') @> to_jsonb(extract(isodow from d)::int),false)
     or exists(select 1 from public.closed_dates c where c.closed_date=d) then
     raise exception 'The office is closed on that date';
  end if;
  if (d+s)<=timezone('Asia/Manila',now()) then raise exception 'Choose a future appointment time'; end if;
  -- Same advisory key as patch 12; held until commit. Queries run after lock.
  perform pg_advisory_xact_lock(721046,d-date '2000-01-01');
  select count(*) filter(where a.start_time<e and a.end_time>s), count(*)
  into taken,day_taken from public.appointments a where a.appt_date=d
    and a.status<>'Cancelled' and a.id is distinct from self_id;
  if day_taken>=150 then raise exception 'Date is fully booked. Choose another date.'; end if;
  if taken>=cap then raise exception 'That time slot is already full'; end if;
end $$;
revoke execute on function public.check_slot(date,time,time,uuid) from public,anon,authenticated;

-- Protect direct writes as well as normal RPC and staff reschedules.
-- Existing legacy times remain valid for ordinary status changes.
create or replace function public.portal_guard_fixed_appointment_update()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.status<>'Cancelled' and (old.status='Cancelled' or
    (new.appt_date,new.start_time,new.end_time) is distinct from (old.appt_date,old.start_time,old.end_time)) then
   perform public.check_slot(new.appt_date,new.start_time,new.end_time,old.id);
 end if;
 return new;
end $$;
revoke execute on function public.portal_guard_fixed_appointment_update() from public,anon,authenticated;
drop trigger if exists zz_appointment_fixed_update on public.appointments;
create trigger zz_appointment_fixed_update before update on public.appointments for each row execute function public.portal_guard_fixed_appointment_update();

-- Authenticated aggregate read only. No student, request, appointment IDs, or reasons.
create or replace function public.appointment_slot_availability(range_start date,range_end date)
returns table(appt_date date,start_time time,end_time time,capacity integer,remaining integer)
language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null then raise exception 'Sign in to view availability'; end if;
 if range_start is null or range_end is null or range_end<range_start or range_end-range_start>31 then
   raise exception 'Choose an availability range of at most 32 days';
 end if;
 return query
 select d.day,f.start_time,f.end_time,f.capacity,
 greatest(0,least(f.capacity-count(a.id) filter(where a.start_time<f.end_time and a.end_time>f.start_time),150-count(a.id)))::integer
 from (select range_start+i as day from generate_series(0,range_end-range_start) g(i)) d
 cross join public.appointment_fixed_slots() f
 left join public.appointments a on a.appt_date=d.day and a.status<>'Cancelled'
 where coalesce(public.setting('operating_days') @> to_jsonb(extract(isodow from d.day)::int),false)
 and not exists(select 1 from public.closed_dates c where c.closed_date=d.day)
 group by d.day,f.start_time,f.end_time,f.capacity order by d.day,f.start_time;
end $$;
revoke execute on function public.appointment_slot_availability(date,date) from public,anon,authenticated;
grant execute on function public.appointment_slot_availability(date,date) to authenticated;
-- Compatibility for PR #47 clients during coordinated deployment.
create or replace function public.appointment_full_intervals(range_start date,range_end date)
returns table(appt_date date,start_time time,end_time time)
language plpgsql security definer set search_path='' as $$
begin
 return query select a.appt_date,a.start_time,a.end_time
 from public.appointment_slot_availability(range_start,range_end) a where a.remaining=0;
end $$;
revoke execute on function public.appointment_full_intervals(date,date) from public,anon;
grant execute on function public.appointment_full_intervals(date,date) to authenticated;

-- A tiny RLS-protected signal table enables other students' bookings to refresh
-- availability without exposing RLS-protected appointment rows.
create table if not exists public.appointment_availability_signals(
 appt_date date primary key, revision bigint not null default 1
);
alter table public.appointment_availability_signals enable row level security;
revoke all on public.appointment_availability_signals from public,anon,authenticated;
grant select on public.appointment_availability_signals to authenticated;
drop policy if exists appointment_signals_read on public.appointment_availability_signals;
create policy appointment_signals_read on public.appointment_availability_signals for select to authenticated using (auth.uid() is not null);
do $$ begin
 if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='appointment_availability_signals') then
  alter publication supabase_realtime add table public.appointment_availability_signals;
 end if;
end $$;
create or replace function public.portal_signal_appointment_capacity()
returns trigger language plpgsql security definer set search_path='' as $$
declare d date; old_day date; new_day date;
begin
 if tg_op<>'INSERT' then old_day:=old.appt_date; end if;
 if tg_op<>'DELETE' then new_day:=new.appt_date; end if;
 if tg_op='UPDATE' and (old.appt_date,old.start_time,old.end_time,old.status) is not distinct from (new.appt_date,new.start_time,new.end_time,new.status) then return null; end if;
 for d in select distinct x from unnest(array[old_day,new_day]) t(x) where x is not null order by x loop
   insert into public.appointment_availability_signals(appt_date,revision) values(d,1)
   on conflict(appt_date) do update set revision=public.appointment_availability_signals.revision+1;
 end loop;
 return null;
end $$;
revoke execute on function public.portal_signal_appointment_capacity() from public,anon,authenticated;
drop trigger if exists appointment_capacity_signal on public.appointments;
create trigger appointment_capacity_signal after insert or update or delete on public.appointments for each row execute function public.portal_signal_appointment_capacity();

-- Duplicate identity: authenticated student + document + requested academic year
-- + requested semester. Purpose/copies/notes/time do not create a new requirement.
-- Legacy records with missing period information block conservatively until staff review.
create or replace function public.portal_requirement_year(d jsonb)
returns text language sql immutable set search_path='' as $$
 select nullif(regexp_replace(lower(btrim(coalesce(d->>'academicYear',''))),'[^0-9-]','','g'),'')
$$;
create or replace function public.portal_requirement_semester(d jsonb)
returns text language sql immutable set search_path='' as $$
 select nullif(lower(btrim(coalesce(nullif(d->>'requestedSemester',''),d->>'semester',''))),'')
$$;
revoke execute on function public.portal_requirement_year(jsonb),public.portal_requirement_semester(jsonb) from public,anon,authenticated;
create or replace function public.portal_requirement_conflict(p_student uuid,p_document text,p_details jsonb,p_exclude uuid)
returns boolean language sql security definer set search_path='' as $$
 select exists(select 1 from public.requests r where r.student_id=p_student
 and lower(btrim(r.document_type))=lower(btrim(p_document))
 and r.id is distinct from p_exclude and r.status not in ('Cancelled','Rejected')
 and (public.portal_requirement_year(r.details) is null or public.portal_requirement_year(p_details) is null or public.portal_requirement_year(r.details)=public.portal_requirement_year(p_details))
 and (public.portal_requirement_semester(r.details) is null or public.portal_requirement_semester(p_details) is null or public.portal_requirement_semester(r.details)=public.portal_requirement_semester(p_details)))
$$;
revoke execute on function public.portal_requirement_conflict(uuid,text,jsonb,uuid) from public,anon,authenticated;
create or replace function public.portal_duplicate_requirement(p_document_type text,p_details jsonb)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or public.auth_role() is distinct from 'student'::public.portal_role then raise exception 'Sign in as a student'; end if;
 return public.portal_requirement_conflict(auth.uid(),p_document_type,p_details,null);
end $$;
revoke execute on function public.portal_duplicate_requirement(text,jsonb) from public,anon,authenticated;
grant execute on function public.portal_duplicate_requirement(text,jsonb) to authenticated;

create or replace function public.portal_guard_duplicate_requirement()
returns trigger language plpgsql security definer set search_path='' as $$
declare yr text; sem text;
begin
 if lower(btrim(new.document_type)) not in ('grade slip','registration form','id printing') or new.status in ('Cancelled','Rejected') then return new; end if;
 yr:=public.portal_requirement_year(new.details); sem:=public.portal_requirement_semester(new.details);
 if tg_op='UPDATE' then
  -- Do not retroactively reject historical duplicates, normal processing or same-key corrections.
  if old.status not in ('Cancelled','Rejected') and new.student_id is not distinct from old.student_id
     and new.document_type is not distinct from old.document_type
     and yr is not distinct from public.portal_requirement_year(old.details)
     and sem is not distinct from public.portal_requirement_semester(old.details) then return new; end if;
 end if;
 if yr is null or yr !~ '^[0-9]{4}-[0-9]{4}$' or sem is null or sem not in ('1st semester','2nd semester','summer') then
   raise exception 'Select a valid academic year and requested semester';
 end if;
 if split_part(yr,'-',2)::int<>split_part(yr,'-',1)::int+1 then raise exception 'Select a valid academic year'; end if;
 -- Serialize the student's same document across periods, including legacy unknown terms.
 perform pg_advisory_xact_lock(hashtextextended('portal-requirement:'||new.student_id::text||':'||lower(btrim(new.document_type)),0));
 if public.portal_requirement_conflict(new.student_id,new.document_type,new.details,new.id) then
   raise exception 'You already have this document request for the same academic year and semester. Check My Request or contact support for reissuance.';
 end if;
 return new;
end $$;
revoke execute on function public.portal_guard_duplicate_requirement() from public,anon,authenticated;
drop trigger if exists zz_request_duplicate_requirement on public.requests;
create trigger zz_request_duplicate_requirement before insert or update on public.requests for each row execute function public.portal_guard_duplicate_requirement();

notify pgrst,'reload schema';
commit;
