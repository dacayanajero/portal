-- Staging only, after patch 11. No committed writes. Uses a future Monday.
begin;
insert into public.app_settings(key,value) values ('lunch_start','"12:00"'::jsonb),('lunch_end','"13:00"'::jsonb)
on conflict(key) do update set value=excluded.value;
do $$
declare d date := (date_trunc('week',timezone('Asia/Manila',now()))::date + 28); s time; e time; rejected boolean;
begin
  foreach s in array array[time '11:30',time '12:00',time '12:30'] loop
    e := s + interval '1 hour'; rejected := false;
    begin
      perform public.check_slot(d,s,e,null);
    exception when others then
      if sqlerrm not like '%lunch break%' then raise; end if;
      rejected := true;
    end;
    if not rejected then raise exception 'Lunch overlap accepted: %',s; end if;
  end loop;
  -- Adjacent slots must not raise lunch error (capacity or closure may still reject).
  foreach s in array array[time '11:00',time '13:00'] loop
    begin perform public.check_slot(d,s,s+interval '1 hour',null);
    exception when others then if sqlerrm like '%lunch break%' then raise; end if; end;
  end loop;
end $$;
rollback;
