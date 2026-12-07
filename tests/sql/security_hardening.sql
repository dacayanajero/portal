-- Run on a disposable staging database AFTER patches 8 and 9.
do $$
declare fn record; r text;
begin
  for fn in select oid,proname from pg_proc where pronamespace='public'::regnamespace
    and proname = any(array['announcements_after','announcements_guard','appointments_after','appointments_before_insert','appointments_before_update','faqs_guard','grant_default_capabilities','guard_profile_update','handle_new_user','messages_after','messages_before_insert','portal_assign_employee_number','portal_faq_snapshot','portal_support_audit_remarks','portal_support_guard','requests_after','requests_before_insert','requests_before_update','require_preparation_before_ready','tickets_after','tickets_before_insert','tickets_before_update']) and prorettype='trigger'::regtype
  loop
    foreach r in array array['anon','authenticated'] loop
      if has_function_privilege(r,fn.oid,'EXECUTE') then
        raise exception 'Unexpected direct execution: % by %',fn.proname,r;
      end if;
    end loop;
  end loop;
  if not has_function_privilege('authenticated','public.mark_request_ready(uuid)','EXECUTE') then
    raise exception 'Required staff RPC lost';
  end if;
  if not has_function_privilege('authenticated','public.auth_role()','EXECUTE') then
    raise exception 'RLS role helper lost';
  end if;
  if exists (select 1 from pg_class c where c.relnamespace='public'::regnamespace and c.relkind='r'
    and (has_table_privilege('anon',c.oid,'TRUNCATE') or has_table_privilege('authenticated',c.oid,'TRUNCATE'))) then
    raise exception 'Browser role can truncate a public table';
  end if;
  if exists (select 1 from pg_class where relnamespace='public'::regnamespace and relkind='r' and not relrowsecurity) then
    raise exception 'Public table without RLS';
  end if;
  if has_table_privilege('authenticated','public.ai_messages','UPDATE') or has_table_privilege('authenticated','public.ai_messages','DELETE') then
    raise exception 'Apply patch 8 before verification';
  end if;
end $$;
