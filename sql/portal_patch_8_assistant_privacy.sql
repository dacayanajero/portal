-- Review and run in Supabase SQL Editor before production use.
-- Existing owner-only policies are retained; restrictive policies add student-role
-- checks even if a permissive policy is added later. No existing chat is deleted.
begin;
alter table public.ai_conversations enable row level security;
alter table public.ai_messages enable row level security;
revoke all on public.ai_conversations, public.ai_messages from public, anon, authenticated;
grant select, insert, delete on public.ai_conversations to authenticated;
grant select, insert on public.ai_messages to authenticated;
drop policy if exists ai_conv_student_gate on public.ai_conversations;
create policy ai_conv_student_gate on public.ai_conversations as restrictive
for all to authenticated
using (user_id = (select auth.uid()) and exists (
  select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'student' and p.is_active))
with check (user_id = (select auth.uid()) and exists (
  select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'student' and p.is_active));
drop policy if exists ai_msg_student_gate on public.ai_messages;
create policy ai_msg_student_gate on public.ai_messages as restrictive
for all to authenticated
using (exists (select 1 from public.ai_conversations c where c.id = conversation_id and c.user_id = (select auth.uid())))
with check (exists (select 1 from public.ai_conversations c where c.id = conversation_id and c.user_id = (select auth.uid())));
-- Indexes support an administrator-approved future retention job.
-- This patch does not change timestamps or enable deletion.
create index if not exists ai_messages_privacy_retention_idx on public.ai_messages (conversation_id, created_at);
create index if not exists ai_conversations_privacy_retention_idx on public.ai_conversations (created_at);
commit;
