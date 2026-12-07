-- Disposable staging only, after patch 11 and 12. Roll back every change.
begin;
update public.app_settings set value='"09:00"'::jsonb where key='operating_start';
update public.app_settings set value='"18:00"'::jsonb where key='operating_end';
update public.app_settings set value='"17:00"'::jsonb where key='latest_start';
update public.app_settings set value='[1,2,3,4,5,6]'::jsonb where key='operating_days';
set constraints appointment_policy_validate immediate;
do $$ begin
 if public.setting('operating_days') @> '6'::jsonb is not true then raise exception 'Saturday policy not saved'; end if;
 if public.setting('operating_start') #>> '{}' <> '09:00' then raise exception 'Hours not saved'; end if;
end $$;
rollback;
