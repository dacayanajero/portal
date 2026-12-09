-- Run on staging after patch 13. Read-only catalog and function checks.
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
rollback;
