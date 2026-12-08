# Dynamic appointment policy

## Recovering the disabled Next button after PR #46

Symptom: Grade Slip, Registration Form, and ID Printing show "Online scheduling is temporarily unavailable. Please contact portal support." Next remains disabled when PostgREST returns PGRST202 for appointment_full_intervals. The frontend must not bypass this check.

Read-only preflight in SQL Editor:

```sql
select to_regprocedure('public.appointment_full_intervals(date,date)') as availability_rpc,
       to_regprocedure('public.portal_validate_appointment_policy()') as policy_validator,
       to_regprocedure('public.check_slot(date,time,time,uuid)') as booking_validator;
```

1. Confirm the target database, back up its schema/data and review earlier patch dependencies. Use a staging copy first. This recovery is for the PR #46 schema; do not overwrite later booking migrations.
2. Run `sql/portal_recover_booking_availability.sql` once in SQL Editor (an atomic alternative to applying patches 11 then 12 individually). Existing appointments and capacity are preserved. The installer adds missing lunch defaults, installs both functions and the deferred policy trigger, checks privileges, and requests a PostgREST schema reload. If any statement fails, roll back and investigate rather than disabling frontend validation.
3. Run `tests/sql/booking_availability_deployment.sql`. It checks the catalog and calls the aggregate RPC with a transaction-local synthetic authenticated context. It creates no account or booking. It does not test the HTTP schema cache.
4. With a real test student account, hard-refresh and sign in. In browser developer tools Network, verify the authenticated POST to /rest/v1/rpc/appointment_full_intervals returns HTTP 200 and a JSON array (an empty array is valid). If PGRST202 persists, check that the frontend points to the same project, the signature/argument names match, and the schema cache has reloaded.
5. On staging, choose a future available date/time in all three services and verify Next and Review & Submit work. Verify full slots, holidays, lunch, failed availability checks, cancellation/reopening, and simultaneous final-slot requests from two accounts. The database must remain authoritative. Do not create production test bookings without approval.

**Deployment gate:** merging this PR does not execute SQL in Supabase. Do not mark the incident resolved until the installer, SQL smoke test and signed-in browser checks pass. No credentials are added to GitHub. Capacity changes and the UI's 150-students-per-day wording are separate policy decisions and are not changed here.


Booking availability: the updated `sql/portal_patch_12_dynamic_appointment_policy.sql` also installs `appointment_full_intervals(date,date)`. Apply the updated patch (after patch 11) before deploying the frontend. The authenticated RPC returns only aggregate full intervals across all services, with no student or request identifiers. The calendar disables dates with no eligible one-hour start; the time picker disables overlapping full slots. All three service forms disable Next and Review & Submit until availability is loaded and the selection is available. Availability refreshes on navigation, focus, booking changes, picker opening, and every 30 seconds while the portal is visible. Failed checks block progression; the database still checks capacity atomically at submission to handle simultaneous bookings. These database changes have not been applied live.

Apply patches 11 then 12 on staging. Supabase app_settings and closed_dates are authoritative; existing admin-only write policies remain. Authorized database administrators can edit operating_days (ISO 1 Monday to 7 Sunday), operating_start, operating_end, latest_start, lunch_start, lunch_end, appointment_capacity, and closed_dates in the Supabase SQL/Table Editor. Time values are JSON strings HH:MM. For interdependent values use one SQL transaction; the deferred guard rejects inconsistent policy. Equal lunch boundaries disable the break. Slot duration intentionally remains 60 minutes to preserve existing workflows. No new Staff Settings policy editor is included. Closed dates are read without reasons; other users' bookings are never fetched for policy guidance. Existing appointments are not rewritten; reconcile any affected reservations explicitly. UI refreshes on login, page navigation, focus, chatbot queries, and before booking/reschedule. Database capacity remains authoritative. Run node --test tests/appointment-policy.test.cjs, npm run test:nlp, existing booking and browser tests, and tests/sql/dynamic_policy.sql on staging. Check Saturday enabled/disabled, dates closed, changed lunch/hours, failed policy load and concurrent bookings. SQL was not applied live. Historical chatbot responses are snapshots, not current policy.
