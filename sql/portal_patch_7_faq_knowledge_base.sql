-- FAQ publication snapshots; apply before deploying the new frontend.
begin;
create table if not exists public.faq_versions (
  faq_id uuid not null references public.faqs(id) on delete cascade,
  version integer not null check(version > 0),
  question text not null, answer text not null, category text not null,
  related_service text, keywords text[] not null default '{}',
  published_at timestamptz not null, publisher text not null,
  is_current boolean not null default true,
  primary key(faq_id,version)
);
create unique index if not exists faq_versions_one_current on public.faq_versions(faq_id) where is_current;
alter table public.faq_versions enable row level security;
revoke all on public.faq_versions from anon, authenticated;
grant select on public.faq_versions to authenticated;
drop policy if exists faq_versions_read on public.faq_versions;
create policy faq_versions_read on public.faq_versions for select to authenticated
using (public.is_staff() and public.has_capability('faqView') or (is_current and public.auth_role() is not null));
drop policy if exists faq_read on public.faqs;
create policy faq_read on public.faqs for select to authenticated
using (public.is_staff() and public.has_capability('faqView'));
-- Preserve shared editing from PR #24, with destructive actions restricted.
drop policy if exists faq_update on public.faqs;
create policy faq_update on public.faqs for update to authenticated
using (public.is_staff() and public.has_capability('faqView') and (public.has_capability('faqManage') or public.has_capability('faqEditOwn')))
with check (public.is_staff() and public.has_capability('faqView') and (public.has_capability('faqManage') or public.has_capability('faqEditOwn')));
drop policy if exists faq_delete on public.faqs;
create policy faq_delete on public.faqs for delete to authenticated
using (public.is_admin() or (status='Draft' and public.is_staff() and public.has_capability('faqView') and (public.has_capability('faqManage') or public.has_capability('faqEditOwn'))));
grant select,insert,update,delete on public.faqs to authenticated;
revoke all on public.faqs from anon;
-- Existing bundled portal guidance becomes editable shared content (not university policy).
insert into public.faqs(id,question,answer,category,related_service,keywords,status,revision,author_name,published_at)
values (md5('rtu-guide:What documents can I request through the system?')::uuid,'What documents can I request through the system?','Open Services to request Grade Slip, Registration Form, ID Printing, Transcript of Records or Certificate of Enrollment. Track submitted requests in My Request. The portal does not generate official academic documents.','General Academic Services',NULL,ARRAY['available services','academic services'],'Published',1,'Portal usage guide',now()),
(md5('rtu-guide:How do I request a Grade Slip?')::uuid,'How do I request a Grade Slip?','Open Services → Grade Slip. Complete the information, review and confirm your schedule. Track your request in My Request.','Document Requests','Grade Slip',ARRAY['request grade slip','kumuha ng grade slip'],'Published',1,'Portal usage guide',now()),
(md5('rtu-guide:How do I get my registration form?')::uuid,'How do I get my registration form?','Open Services → Registration Form. Complete the displayed information, select a schedule and confirm. Track your request in My Request. This does not verify official enrollment.','Document Requests','Registration Form',ARRAY['request registration form','kumuha ng regiform'],'Published',1,'Portal usage guide',now()),
(md5('rtu-guide:How do I use ID Printing?')::uuid,'How do I use ID Printing?','Open Services → ID Printing. Complete the information, choose a schedule and confirm. The portal does not print a physical ID.','Document Requests','ID Printing',ARRAY['request id printing','lost student id'],'Published',1,'Portal usage guide',now()),
(md5('rtu-guide:How do I request TOR or COE?')::uuid,'How do I request TOR or COE?','Open Services and select Request TOR or Request COE. Complete the displayed request information and submit. Track it in My Request.','Document Requests',NULL,ARRAY['request tor','request coe','request transcript of records'],'Published',1,'Portal usage guide',now()),
(md5('rtu-guide:How can I schedule an appointment?')::uuid,'How can I schedule an appointment?','Choose a service with scheduling, select an available date and time, review and confirm. Staff manage confirmation and rescheduling.','Appointments',NULL,ARRAY['book appointment','schedule appointment'],'Published',1,'Portal usage guide',now()),
(md5('rtu-guide:What should I do if my appointment is cancelled?')::uuid,'What should I do if my appointment is cancelled?','Review the appointment in My Request and contact support if you need assistance. Support replies do not automatically reschedule appointments.','Appointments',NULL,ARRAY['cancelled appointment','reschedule appointment'],'Published',1,'Portal usage guide',now()),
(md5('rtu-guide:Where can I track my request?')::uuid,'Where can I track my request?','Open My Request and select View Progress to review your status and activity history. Ready for Pickup differs from Released.','Document Requests',NULL,ARRAY['track request','view progress'],'Published',1,'Portal usage guide',now()),
(md5('rtu-guide:How long does it take to process my request?')::uuid,'How long does it take to process my request?','Processing time depends on staff review. Check My Request for recorded progress and confirm official processing times with the university.','Document Requests',NULL,ARRAY['processing time','how many days','ilang araw'],'Published',1,'Portal usage guide',now()),
(md5('rtu-guide:Can I cancel or modify my request?')::uuid,'Can I cancel or modify my request?','Open My Request to inspect available actions. If you cannot cancel or correct your request, contact support.','Document Requests',NULL,ARRAY['cancel request','modify request'],'Published',1,'Portal usage guide',now()),
(md5('rtu-guide:How can I update my profile?')::uuid,'How can I update my profile?','Open My Profile and select Edit. Profile edits currently save in your browser and do not update official enrollment records.','Student Records',NULL,ARRAY['edit profile','update profile'],'Published',1,'Portal usage guide',now()),
(md5('rtu-guide:How can I view my grades?')::uuid,'How can I view my grades?','The portal does not display official grades. Request a Grade Slip through Services and track it in My Request.','Student Records','Grade Slip',ARRAY['view grades','check grades'],'Published',1,'Portal usage guide',now()),
(md5('rtu-guide:How does account and password help work?')::uuid,'How does account and password help work?','Use Settings to change your password or Forgot Password on the login screen. Follow the email recovery link.','Account and Login',NULL,ARRAY['forgot password','reset password'],'Published',1,'Portal usage guide',now()),
(md5('rtu-guide:How can I contact support or check my support ticket?')::uuid,'How can I contact support or check my support ticket?','Open Help → Contact Support. Choose a category, enter the subject and description, and optionally link your own request. Check My Support Tickets for messages and status.','General Academic Services',NULL,ARRAY['contact support','support ticket'],'Published',1,'Portal usage guide',now()),
(md5('rtu-guide:Where can I confirm official requirements, fees or processing times?')::uuid,'Where can I confirm official requirements, fees or processing times?','Confirm official requirements, fees, deadlines and processing times with the authorized university office. Portal guidance does not establish official policy.','General Academic Services',NULL,ARRAY['official requirements','official fees'],'Published',1,'Portal usage guide',now()),
(md5('rtu-guide:When is the enrollment schedule for the next term?')::uuid,'When is the enrollment schedule for the next term?','Check published Announcements and confirm official enrollment dates with the registrar. A portal appointment is not the enrollment calendar.','General Academic Services','Registration Form',ARRAY['enrollment schedule','enrollment date'],'Published',1,'Portal usage guide',now())
on conflict(id) do nothing;
-- Backfill any previously published entries.
insert into public.faq_versions(faq_id,version,question,answer,category,related_service,keywords,published_at,publisher)
select id,1,question,answer,category,related_service,keywords,coalesce(published_at,updated_at),coalesce(author_name,'Portal staff')
from public.faqs f where status='Published' and not exists(select 1 from public.faq_versions v where v.faq_id=f.id)
on conflict do nothing;
create or replace function public.faqs_guard() returns trigger language plpgsql security definer set search_path='' as $$
declare actor public.profiles; publishing boolean;
begin
  if auth.uid() is null then
    new.updated_at := now(); return new;
  end if;
  if not public.is_staff() then raise exception 'Staff access required'; end if;
  select * into actor from public.profiles where id=auth.uid();
  if length(btrim(new.question)) not between 1 and 180 or length(btrim(new.answer)) not between 1 and 5000
    or cardinality(new.keywords)>20 or length(array_to_string(new.keywords,','))>500
    or new.category not in ('Document Requests','Appointments','Student Records','Account and Login','Portal Technical Support','General Academic Services')
    or (new.related_service is not null and not exists(select 1 from public.document_types where name=new.related_service and is_active))
    then raise exception 'Invalid FAQ content'; end if;
  if tg_op='INSERT' then
    if not public.has_capability('faqCreate') then raise exception 'FAQ create permission required'; end if;
    new.author_id:=auth.uid(); new.author_name:=actor.full_name; new.updated_by:=auth.uid();
    new.status:='Draft'; new.revision:=1; new.published_at:=null; new.created_at:=now(); new.updated_at:=now(); return new;
  end if;
  if old.status='Archived' then raise exception 'Archived FAQs cannot be changed'; end if;
  new.id:=old.id; new.author_id:=old.author_id; new.author_name:=old.author_name; new.created_at:=old.created_at;
  publishing:= new.status='Published' and (old.status is distinct from new.status or new.published_at is distinct from old.published_at);
  if publishing then
    if not public.has_capability('faqPublish') then raise exception 'FAQ publish permission required'; end if;
    new.published_at:=clock_timestamp();
  else
    new.published_at:=old.published_at;
  end if;
  if new.status='Archived' and old.status is distinct from new.status then
    if not public.has_capability('faqArchive') then raise exception 'FAQ archive permission required'; end if;
  elsif new.status='Draft' and old.status='Published' then raise exception 'Archive published FAQs rather than reverting status';
  end if;
  new.revision:=old.revision+1; new.updated_by:=auth.uid(); new.updated_at:=now(); return new;
end $$;
create or replace function public.portal_faq_snapshot() returns trigger language plpgsql security definer set search_path='' as $$
begin
  if new.status='Archived' then
    update public.faq_versions set is_current=false where faq_id=new.id and is_current;
  elsif new.status='Published' and (old.status is distinct from new.status or old.published_at is distinct from new.published_at) then
    update public.faq_versions set is_current=false where faq_id=new.id and is_current;
    insert into public.faq_versions(faq_id,version,question,answer,category,related_service,keywords,published_at,publisher)
    values(new.id,coalesce((select max(version)+1 from public.faq_versions where faq_id=new.id),1),new.question,new.answer,new.category,new.related_service,new.keywords,new.published_at,
      coalesce((select full_name from public.profiles where id=new.updated_by),new.author_name,'Portal staff'));
  end if;
  return new;
end $$;
revoke execute on function public.portal_faq_snapshot() from public, anon, authenticated;
revoke execute on function public.faqs_guard() from public, anon, authenticated;
drop trigger if exists portal_faq_snapshot on public.faqs;
create trigger portal_faq_snapshot after update on public.faqs for each row execute function public.portal_faq_snapshot();
-- Explicit publication command; security invoker preserves RLS and optimistic concurrency.
create or replace function public.portal_save_faq(p_id uuid,p_revision integer,p_question text,p_answer text,p_category text,p_service text,p_keywords text[],p_publish boolean)
returns uuid language plpgsql security invoker set search_path='' as $$
declare saved public.faqs;
begin
  if not public.is_staff() or not public.has_capability('faqView') then raise exception 'FAQ staff access required'; end if;
  if p_publish and not public.has_capability('faqPublish') then raise exception 'FAQ publish permission required'; end if;
  if p_revision is null then
    insert into public.faqs(id,question,answer,category,related_service,keywords)
      values(p_id,p_question,p_answer,p_category,nullif(p_service,''),p_keywords) returning * into saved;
    if p_publish then
      update public.faqs set status='Published',published_at=clock_timestamp() where id=saved.id returning * into saved;
    end if;
  else
    update public.faqs set question=p_question,answer=p_answer,category=p_category,related_service=nullif(p_service,''),keywords=p_keywords,
      status=case when p_publish then 'Published'::public.faq_status else status end,
      published_at=case when p_publish then clock_timestamp() else published_at end
      where id=p_id and revision=p_revision returning * into saved;
  end if;
  if saved.id is null then raise exception 'FAQ changed or is not editable; reload and try again'; end if;
  return saved.id;
end $$;
revoke execute on function public.portal_save_faq(uuid,integer,text,text,text,text,text[],boolean) from public,anon;
grant execute on function public.portal_save_faq(uuid,integer,text,text,text,text,text[],boolean) to authenticated;
-- Existing announcement publisher already trusted with public content; no blanket staff grant.
insert into public.staff_capabilities(user_id,capability)
select distinct c.user_id, x.cap
from public.staff_capabilities c join public.profiles p on p.id=c.user_id
cross join (values('faqPublish'),('faqArchive'),('faqManage')) x(cap)
where c.capability='publish' and p.role='staff' and p.is_active
and exists(select 1 from public.staff_capabilities e where e.user_id=c.user_id and e.capability='faqCreate')
on conflict do nothing;
-- Realtime changes are invalidation only; published FAQ retrieval is also refreshed on each chatbot question.
do $$ begin
  if exists(select 1 from pg_publication where pubname='supabase_realtime') then
    if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='faq_versions') then
      alter publication supabase_realtime add table public.faq_versions;
    end if;
    if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='faqs') then
      alter publication supabase_realtime add table public.faqs;
    end if;
  end if;
end $$;
commit;
