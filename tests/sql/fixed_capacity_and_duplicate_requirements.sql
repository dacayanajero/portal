-- Disposable staging only after patch 13. Catalog checks and transactional fixtures.
-- Requires an active test student with no existing requests and all three document types.
-- ALL fixture rows are rolled back (sequence numbers may still advance).
begin;
do $$ declare n integer; total integer; begin
 select count(*),sum(capacity) into n,total from public.appointment_fixed_slots();
 if n<>8 or total<>150 then raise exception 'Fixed slot total incorrect'; end if;
 if (select sum(capacity) from public.appointment_fixed_slots() where start_time<time '12:00')<>75
 or (select sum(capacity) from public.appointment_fixed_slots() where start_time>=time '13:00')<>75 then raise exception 'Session distribution incorrect'; end if;
 if (select capacity from public.appointment_fixed_slots() where start_time=time '11:00')<>18
 or (select capacity from public.appointment_fixed_slots() where start_time=time '16:00')<>18
 or exists(select 1 from public.appointment_fixed_slots() where start_time=time '12:00') then raise exception 'Incorrect slot distribution'; end if;
 if has_function_privilege('anon','public.appointment_slot_availability(date,date)','EXECUTE')
 or not has_function_privilege('authenticated','public.appointment_slot_availability(date,date)','EXECUTE')
 or has_function_privilege('authenticated','public.portal_requirement_conflict(uuid,text,jsonb,uuid)','EXECUTE')
 or has_table_privilege('authenticated','public.appointment_availability_signals','INSERT')
 or has_table_privilege('anon','public.appointment_availability_signals','SELECT') then raise exception 'Unexpected permissions'; end if;
 if not exists(select 1 from pg_trigger where tgname='zz_request_duplicate_requirement' and tgenabled<>'D')
 or not exists(select 1 from pg_trigger where tgname='appointment_capacity_signal' and tgenabled<>'D') then raise exception 'Missing guard or signal'; end if;
 if public.portal_requirement_year('{"academicYear":" A.Y. 2026-2027 "}'::jsonb)<>'2026-2027'
 or public.portal_requirement_semester('{"semester":"1st Semester","requestedSemester":"2nd Semester"}'::jsonb)<>'2nd semester' then raise exception 'Requirement normalization incorrect'; end if;
 begin
  perform public.check_slot(current_date+30,time '08:30',time '09:30',null);
  raise exception 'Off-grid booking accepted';
 exception when others then if sqlerrm not like '%fixed one-hour%' then raise; end if;
 end;
end $$;
-- Exercise the actual triggers, not just the catalog. Do not run in production.
do $regression$
declare
 student uuid; day_to_book date; req uuid; appt uuid; first_appt uuid;
 slot record; i integer; n integer:=0; yr integer;
 requirement jsonb; doc_type text;
 base_term jsonb:='{"academicYear":"2990-2991","requestedSemester":"1st Semester"}';
begin
 if auth.uid() is not null then raise exception 'Run as database owner in disposable staging'; end if;
 select p.id into student from public.profiles p where p.role='student' and p.is_active
 and not exists(select 1 from public.requests r where r.student_id=p.id) limit 1;
 if student is null then raise exception 'Create an unused staging student account before running behavioral tests'; end if;
 if (select count(*) from public.document_types where name in ('Grade Slip','Registration Form','ID Printing') and is_active)<>3 then
  raise exception 'Seed the three active service types in staging';
 end if;
 select current_date+g.offset_day into day_to_book from generate_series(60,120) g(offset_day)
 where coalesce(public.setting('operating_days') @> to_jsonb(extract(isodow from current_date+g.offset_day)::int),false)
 and not exists(select 1 from public.closed_dates c where c.closed_date=current_date+g.offset_day)
 and not exists(select 1 from public.appointments a where a.appt_date=current_date+g.offset_day)
 limit 1;
 if day_to_book is null then raise exception 'No unused future test date'; end if;

 insert into public.requests(student_id,document_type,purpose,details)
 values(student,'Grade Slip','Test first request',base_term) returning id into req;
 begin
  insert into public.requests(student_id,document_type,purpose,details)
  values(student,'Grade Slip','Different purpose',base_term||'{"copies":9,"notes":"different"}');
  raise exception 'Duplicate pending request accepted';
 exception when others then if sqlerrm not like '%already have this document request%' then raise; end if; end;
 update public.requests set status='Cancelled',cancel_reason='Staging fixture' where id=req;
 insert into public.requests(student_id,document_type,purpose,details,status)
 values(student,'Grade Slip','Released fixture',base_term,'Released');
 begin
  insert into public.requests(student_id,document_type,purpose,details)
  values(student,'Grade Slip','Released duplicate',base_term);
  raise exception 'Duplicate released request accepted';
 exception when others then if sqlerrm not like '%already have this document request%' then raise; end if; end;
 insert into public.requests(student_id,document_type,purpose,details)
 values(student,'Registration Form','Different service',base_term),
       (student,'Grade Slip','Different semester',base_term||'{"requestedSemester":"2nd Semester"}');
 insert into public.requests(student_id,document_type,purpose,details,status)
 values(student,'ID Printing','Rejected fixture',base_term,'Rejected');
 insert into public.requests(student_id,document_type,purpose,details)
 values(student,'ID Printing','Retry after rejection',base_term);

 -- Fill the actual shared quotas across all eight slots. Unique fixture years
 -- isolate capacity from the duplicate requirement guard; no real records.
 for slot in select * from public.appointment_fixed_slots() order by start_time loop
  for i in 1..slot.capacity loop
   n:=n+1; yr:=3000+n;
   requirement:=jsonb_build_object('academicYear',yr::text||'-'||(yr+1)::text,'requestedSemester','1st Semester');
   doc_type:=(array['Grade Slip','Registration Form','ID Printing'])[1+(n%3)];
   insert into public.requests(student_id,document_type,purpose,details)
   values(student,doc_type,'Capacity fixture',requirement) returning id into req;
   insert into public.appointments(request_id,appt_date,start_time,end_time)
   values(req,day_to_book,slot.start_time,slot.end_time) returning id into appt;
   if n=1 then first_appt:=appt; end if;
  end loop;
  begin
   perform public.check_slot(day_to_book,slot.start_time,slot.end_time,null);
   raise exception 'Full slot accepted';
  exception when others then if sqlerrm not like '%already full%' and sqlerrm not like '%fully booked%' then raise; end if; end;
 end loop;
 if n<>150 then raise exception 'Expected exactly 150 bookings'; end if;
 update public.appointments set status='Cancelled',reason='Staging cancellation' where id=first_appt;
 perform public.check_slot(day_to_book,time '08:00',time '09:00',null);
 insert into public.requests(student_id,document_type,purpose,details)
 values(student,'Grade Slip','Replacement fixture','{"academicYear":"3998-3999","requestedSemester":"1st Semester"}') returning id into req;
 insert into public.appointments(request_id,appt_date,start_time,end_time)
 values(req,day_to_book,time '08:00',time '09:00');
 if (select count(*) from public.appointments a where a.appt_date=day_to_book and a.status<>'Cancelled')<>150 then
  raise exception 'Cancellation replacement did not restore correct daily quota';
 end if;
 if not exists(select 1 from public.appointment_availability_signals s where s.appt_date=day_to_book and s.revision>=152) then raise exception 'Missing committed-change signal updates'; end if;
end $regression$;
rollback;
