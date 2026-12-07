-- Apply patch 8 (assistant privacy) first; no existing rows changed.
-- Revoke direct API execution of verified trigger-only functions, not RPCs
-- or helpers used by RLS. PostgreSQL triggers execute independently of the
-- caller's EXECUTE grant once created.
begin;
revoke execute on function public.announcements_after() from public, anon, authenticated;
revoke execute on function public.announcements_guard() from public, anon, authenticated;
revoke execute on function public.appointments_after() from public, anon, authenticated;
revoke execute on function public.appointments_before_insert() from public, anon, authenticated;
revoke execute on function public.appointments_before_update() from public, anon, authenticated;
revoke execute on function public.faqs_guard() from public, anon, authenticated;
revoke execute on function public.grant_default_capabilities() from public, anon, authenticated;
revoke execute on function public.guard_profile_update() from public, anon, authenticated;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.messages_after() from public, anon, authenticated;
revoke execute on function public.messages_before_insert() from public, anon, authenticated;
revoke execute on function public.portal_assign_employee_number() from public, anon, authenticated;
revoke execute on function public.portal_faq_snapshot() from public, anon, authenticated;
revoke execute on function public.portal_support_audit_remarks() from public, anon, authenticated;
revoke execute on function public.portal_support_guard() from public, anon, authenticated;
revoke execute on function public.requests_after() from public, anon, authenticated;
revoke execute on function public.requests_before_insert() from public, anon, authenticated;
revoke execute on function public.requests_before_update() from public, anon, authenticated;
revoke execute on function public.require_preparation_before_ready() from public, anon, authenticated;
revoke execute on function public.tickets_after() from public, anon, authenticated;
revoke execute on function public.tickets_before_insert() from public, anon, authenticated;
revoke execute on function public.tickets_before_update() from public, anon, authenticated;
-- Maintain the existing authenticated RPC grants and RLS helpers.
-- Add missing supporting indexes without modifying rows.
create index if not exists ai_conversations_owner_idx on public.ai_conversations(user_id);
create index if not exists ai_messages_conversation_idx on public.ai_messages(conversation_id);
create index if not exists announcement_reads_announcement_idx on public.announcement_reads(announcement_id);
-- TRUNCATE is not governed by row-level security. Browser roles need no
-- table-wide truncate, foreign-key creation or trigger creation permissions.
revoke truncate, references, trigger on table public.app_settings, public.closed_dates, public.document_types, public.profiles, public.staff_capabilities, public.user_preferences, public.audit_log, public.notifications, public.requests, public.appointments, public.support_tickets, public.support_messages, public.faqs, public.announcements, public.announcement_versions, public.announcement_reads, public.ai_conversations, public.ai_messages, public.faq_versions from public, anon, authenticated;
commit;
