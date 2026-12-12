# Bug Tracking and Issue Resolution Documentation

**Project:** RTU – Pasig Portal | **Repository:** [dacayanajero/portal](https://github.com/dacayanajero/portal)  
**Evidence snapshot:** December 12, 2026 | **Scope:** Historical pull requests #1–#56

This consolidated retrospective register records software defects, corrective work, technical risks, and development changes identified during portal implementation. It is intended as a single reference for capstone documentation, maintenance and quality assurance. It is not a claim that every historical change is deployed or every issue is resolved in production.

## Contents

- [1. Tracking overview](#1-tracking-overview)
- [2. Consolidated defect and issue register](#2-consolidated-defect-and-issue-register)
- [3. Complete pull request history](#3-complete-pull-request-history)
- [4. Verification and outstanding follow-up](#4-verification-and-outstanding-follow-up)
- [5. Recommended tracking workflow](#5-recommended-tracking-workflow)
- [6. Capstone evidence and source references](#6-capstone-evidence-and-source-references)

## 1. Tracking overview

| Metric | Historical snapshot |
|---|---:|
| Pull requests reviewed | 56 |
| Merged pull requests | 52 |
| Closed without merge | 4 |
| Separate GitHub Issues found in original audit | 0 |
| Consolidated issue groups in this register | 24 |

Closed-unmerged records: [#23](https://github.com/dacayanajero/portal/pull/23), [#31](https://github.com/dacayanajero/portal/pull/31), [#33](https://github.com/dacayanajero/portal/pull/33), [#53](https://github.com/dacayanajero/portal/pull/53). The original SDLC documentation PR (#23) was not merged; this new register is a separate consolidated record.

**Evidence conventions:** BT identifiers are retrospective grouping identifiers, not GitHub Issue numbers. PR creation date is the earliest recorded PR date for each group, not necessarily the original date a defect was discovered. Severity, priority, assigned owner and actual resolution date are not fabricated when unavailable. A merged PR indicates source integration, not successful production deployment, SQL migration, user acceptance or full CI. Test statements are historical reports from PR descriptions; no new runtime or database tests were performed to prepare this register.

## 2. Consolidated defect and issue register

| ID | First PR date (UTC) | Module | Issue / condition | Corrective action | Evidence / status | Testing evidence and limitations |
|---|---|---|---|---|---|---|
| BT-01 | 2026-11-03 | Frontend / configuration | Missing frontend files and incorrect Supabase client loading | Restored tracked assets, corrected configuration and script order | [#1](https://github.com/dacayanajero/portal/pull/1) — Merged | PR reports inventory/checksum comparison; full runtime not established. |
| BT-02 | 2026-11-03 | Authentication | Incorrect signup label and confusing email rate-limit errors | Corrected student-number label and presented actionable errors | [#3](https://github.com/dacayanajero/portal/pull/3) — Merged | Manual signup verification requested. |
| BT-03 | 2026-11-03 | Academic requests / scheduling | Requests appeared locally but not in Supabase | Replaced browser-only writes with authenticated database persistence and transactional request/appointment creation | [#4](https://github.com/dacayanajero/portal/pull/4) — Merged | See PR verification and deployment instructions; current live behavior not independently retested. |
| BT-04 | 2026-11-04 | Staff processing | Preparation checkboxes reverted; errors were hidden | Implemented staff RPC persistence, async feedback and visible checklist error messages | [#5](https://github.com/dacayanajero/portal/pull/5) — Merged; [#6](https://github.com/dacayanajero/portal/pull/6) — Merged | PR #6 notes live SQL prerequisite was not verifiable from GitHub. |
| BT-05 | 2026-11-21 | Appointment scheduling | Cancellation and rescheduling inconsistencies; overlapping bookings | Synchronized linked records and introduced transactional occupancy validation | [#8](https://github.com/dacayanajero/portal/pull/8) — Merged | PR reports authenticated rollback-only database cases and local booking/recovery regressions passed. |
| BT-06 | 2026-11-21 | Announcements | Browser-only persistence and stale cached scripts | Implemented shared Supabase announcement service and cache-busting; earlier implementation reverted | [#10](https://github.com/dacayanajero/portal/pull/10) — Merged; [#11](https://github.com/dacayanajero/portal/pull/11) — Merged; [#12](https://github.com/dacayanajero/portal/pull/12) — Merged; [#13](https://github.com/dacayanajero/portal/pull/13) — Merged | PR #12 manual cross-account QA pending; #13 specifies hard-refresh and database row check. |
| BT-07 | 2026-11-21 | Notifications | Alerts required refresh or displayed obsolete intake items | Added Realtime refresh and recipient-scoped read/obsolete alert handling | [#14](https://github.com/dacayanajero/portal/pull/14) — Merged; [#15](https://github.com/dacayanajero/portal/pull/15) — Merged | PR #14 reports publication membership verified; browser end-to-end checks pending in PR records. |
| BT-08 | 2026-11-24 | Support tickets | Browser-only tickets and completion workflow issues | Added Supabase ticket/message integration and completion changes | [#18](https://github.com/dacayanajero/portal/pull/18) — Merged; [#19](https://github.com/dacayanajero/portal/pull/19) — Merged | PR #18 requires SQL and cross-account acceptance tests; #19 has no description. |
| BT-09 | 2026-11-24 | Staff identity | Staff role / employee identity correction | Staff role and employee-related fix documented by PR title | [#20](https://github.com/dacayanajero/portal/pull/20) — Merged | PR body absent; exact root cause and test result not established. |
| BT-10 | 2026-12-04 | AI assistant | Shortcuts failed to open chat dialog | Opened dialog before busy/NLP checks, delegated clicks and kept errors visible | [#27](https://github.com/dacayanajero/portal/pull/27) — Merged | Mock regression tests added, not executed in PR environment; browser reproduction pending. |
| BT-11 | 2026-12-04 | Navigation / UI | Services dropdown and redundant assistant launchers | Removed dropdown and duplicate hardcoded launchers; retained shared chat and direct service route | [#31](https://github.com/dacayanajero/portal/pull/31) — Closed, unmerged; [#34](https://github.com/dacayanajero/portal/pull/34) — Merged; [#35](https://github.com/dacayanajero/portal/pull/35) — Merged | Static checks reported; #31 closed unmerged, #34 merged; full browser verification not established. |
| BT-12 | 2026-12-04 | AI assistant | Opening mascot submitted artificial question; generic capabilities response | Introduced welcome-only opening and explicit capabilities answer | [#37](https://github.com/dacayanajero/portal/pull/37) — Merged; [#38](https://github.com/dacayanajero/portal/pull/38) — Merged | Targeted mocked/NLP checks reported passed; full suite/browser verification pending. |
| BT-13 | 2026-12-06 | Authentication / role routing | Unclear validation feedback and incorrect role entry flow | Added role-aware prompts, role verification and session cleanup | [#39](https://github.com/dacayanajero/portal/pull/39) — Merged | Mock and browser tests listed; live account/device verification still required in PR record. |
| BT-14 | 2026-12-06 | Scheduling / NLP | Weekend, lunch and office-hour responses not consistently handled | Recognized time and scheduling intent, then shared database appointment policy | [#40](https://github.com/dacayanajero/portal/pull/40) — Merged; [#44](https://github.com/dacayanajero/portal/pull/44) — Merged; [#45](https://github.com/dacayanajero/portal/pull/45) — Merged | Isolated JS checks reported for #40/#45; SQL staging and full browser tests not established. |
| BT-15 | 2026-12-06 | Assistant privacy / database security | Excess chat data and directly executable trigger-only routines | Restricted saved content, staged chat access gates and revoked direct trigger-only execution in SQL patch | [#41](https://github.com/dacayanajero/portal/pull/41) — Merged; [#42](https://github.com/dacayanajero/portal/pull/42) — Merged | Catalog metadata reviewed; #42 SQL assertions added, SQL execution not established by PR. |
| BT-16 | 2026-12-07 | Request lifecycle | Terminal requests could leave linked appointments inconsistent | Staged transactional lifecycle reconciliation and rejection of new bookings for terminal requests | [#43](https://github.com/dacayanajero/portal/pull/43) — Merged | SQL and manual staging cases included; PR does not establish live execution. |
| BT-17 | 2026-12-08 | Booking availability | Next/Review blocked when required availability RPC was missing | Added shared availability checks and recovery SQL with prerequisite assertions | [#46](https://github.com/dacayanajero/portal/pull/46) — Merged; [#47](https://github.com/dacayanajero/portal/pull/47) — Merged | #47 reports missing functions confirmed by read-only inspection; installer and authenticated browser verification required. |
| BT-18 | 2026-12-09 | Capacity / duplicate requests | Insufficient throughput and duplicate academic requests | Implemented fixed shared daily capacity and duplicate-document validation | [#48](https://github.com/dacayanajero/portal/pull/48) — Merged | Tests included; PR record says not yet run and coordinated SQL deployment required. |
| BT-19 | 2026-12-09 | Error handling | Technical provider wording and unclear duplicate warning | Added plain-language error translation and simplified duplicate warning | [#49](https://github.com/dacayanajero/portal/pull/49) — Merged; [#54](https://github.com/dacayanajero/portal/pull/54) — Merged | #54 reports targeted translation check passed; full CI/browser review not established. |
| BT-20 | 2026-12-09 | Reporting / QA | Release totals inconsistent with staff-recorded release evidence | Aligned report evidence, paginated data and added isolated regression and reconciliation checks | [#50](https://github.com/dacayanajero/portal/pull/50) — Merged | Verified mismatch reported; full actual CI/staging evidence not established by PR description. |
| BT-21 | 2026-12-09 | Database migration | Patch 13 prerequisite DO block had invalid delimiter syntax | Corrected PostgreSQL dollar quoting without changing capacity rules | [#51](https://github.com/dacayanajero/portal/pull/51) — Merged | Read-only prerequisite check reported; full migration requires staging validation. |
| BT-22 | 2026-12-09 | Chat history | Saved assistant history not visibly accessible as requested | Proposed visibility and newest-conversation restoration changes | [#53](https://github.com/dacayanajero/portal/pull/53) — Closed, unmerged | Closed without merge; aggregate API response success does not verify the specific browser behavior. |
| BT-23 | 2026-12-09 | Password recovery / QA | Stale browser authentication fixtures and recovery regression failures | Updated mocks, recovery redirect coverage, valid student fixture and CI action runtime | [#55](https://github.com/dacayanajero/portal/pull/55) — Merged | Targeted isolated checks reported; full GitHub CI pending in PR record. |
| BT-24 | 2026-12-10 | Student services / settings | Student services and settings fix recorded without a detailed description | Merged changes referenced by PR title; consult Files changed for implementation details | [#56](https://github.com/dacayanajero/portal/pull/56) — Merged | No PR body; exact defect, cause and test results not established. |

### Selected root-cause and resolution notes

- **BT-03:** PR #4 identified localStorage as the persistence layer for academic requests despite Supabase authentication. The correction used authenticated database operations and an atomic request/appointment RPC. Check persistence from another authenticated session rather than relying on local browser state.
- **BT-04:** PR #5 identified an unsupported preparation-check write path and a synchronous UI handler. The fix introduced staff-only RPCs and asynchronous state feedback. PR #6 addressed hidden errors and missing-RPC guidance.
- **BT-10:** PR #27 identified code paths that returned before opening the assistant (busy history or NLP errors). Opening the dialog first and exposing errors reduced silent failure; the original browser symptom was not reproduced in that PR's environment.
- **BT-17:** PR #47 reported read-only inspection showing missing availability/policy routines after PR #46. The recovery installer addresses that deployment dependency; merge alone is insufficient evidence of SQL application.
- **BT-20:** PR #50 identified obsolete report checks against release evidence that no longer matched the staff-recorded release workflow. The correction aligned the report logic and provided reconciliation checks.
- **BT-21:** PR #51 identified a malformed PostgreSQL dollar-quoted DO block. Correcting the delimiters fixes the identified syntax issue; staging validation remains separate.

## 3. Complete pull request history

The following index includes features and documentation as well as defect fixes, so that changes can be traced without misclassifying all PRs as bugs. Dates are UTC dates from GitHub metadata. A dash denotes no merge date. Classifications are editorial groupings based on PR titles/descriptions.

| PR | Created | Merged date | Status | Change category | GitHub title |
|---|---|---|---|---|---|
| [#1](https://github.com/dacayanajero/portal/pull/1) | 2026-11-03 | 2026-11-03 | Merged | Restoration / fix | Restore all portal frontend files and configure Supabase client loading |
| [#2](https://github.com/dacayanajero/portal/pull/2) | 2026-11-03 | 2026-11-03 | Merged | Integration | Connect RTU portal registration and login to Supabase Authentication |
| [#3](https://github.com/dacayanajero/portal/pull/3) | 2026-11-03 | 2026-11-03 | Merged | Fix | Correct signup student-number label and email rate-limit feedback |
| [#4](https://github.com/dacayanajero/portal/pull/4) | 2026-11-03 | 2026-11-03 | Merged | Integration / fix | Connect document requests and appointment scheduling to Supabase |
| [#5](https://github.com/dacayanajero/portal/pull/5) | 2026-11-04 | 2026-11-04 | Merged | Fix | Fix staff preparation checkboxes with Supabase persistence |
| [#6](https://github.com/dacayanajero/portal/pull/6) | 2026-11-04 | 2026-11-04 | Merged | Fix | Show Supabase preparation checkbox errors beside the checklist |
| [#7](https://github.com/dacayanajero/portal/pull/7) | 2026-11-21 | 2026-11-21 | Merged | Feature / recovery | Enable email password recovery for the RTU portal |
| [#8](https://github.com/dacayanajero/portal/pull/8) | 2026-11-21 | 2026-11-21 | Merged | Fix | Fix student cancellation, overlapping bookings and rescheduled times |
| [#9](https://github.com/dacayanajero/portal/pull/9) | 2026-11-21 | 2026-11-21 | Merged | Feature | Let staff release ready documents and update the student's account |
| [#10](https://github.com/dacayanajero/portal/pull/10) | 2026-11-21 | 2026-11-21 | Merged | Integration / superseded | Publish announcements immediately with a single end date and Supabase student feed |
| [#11](https://github.com/dacayanajero/portal/pull/11) | 2026-11-21 | 2026-11-21 | Merged | Revert | Revert "Publish announcements immediately with a single end date and Supabase student feed" |
| [#12](https://github.com/dacayanajero/portal/pull/12) | 2026-11-21 | 2026-11-21 | Merged | Integration / fix | Connect announcement portal to Supabase (phase 1) |
| [#13](https://github.com/dacayanajero/portal/pull/13) | 2026-11-21 | 2026-11-21 | Merged | Fix | Refresh cached announcement scripts after Supabase integration |
| [#14](https://github.com/dacayanajero/portal/pull/14) | 2026-11-21 | 2026-11-21 | Merged | Integration / fix | Enable Supabase Realtime notifications and live portal synchronization |
| [#15](https://github.com/dacayanajero/portal/pull/15) | 2026-11-22 | 2026-11-22 | Merged | Fix | Dismiss read and completed request notifications from inbox |
| [#16](https://github.com/dacayanajero/portal/pull/16) | 2026-11-23 | 2026-11-23 | Merged | Frontend update | Updated frontend pages and functionality |
| [#17](https://github.com/dacayanajero/portal/pull/17) | 2026-11-24 | 2026-11-24 | Merged | Frontend update | Updated dashboard, profile, and settings frontend |
| [#18](https://github.com/dacayanajero/portal/pull/18) | 2026-11-24 | 2026-11-24 | Merged | Integration / fix | Connect Contact Us support tickets to Supabase |
| [#19](https://github.com/dacayanajero/portal/pull/19) | 2026-11-24 | 2026-11-24 | Merged | Fix | Fix/support ticket completion |
| [#20](https://github.com/dacayanajero/portal/pull/20) | 2026-11-24 | 2026-11-24 | Merged | Fix | Fix/staff role employee |
| [#21](https://github.com/dacayanajero/portal/pull/21) | 2026-11-24 | 2026-11-24 | Merged | Security enhancement | Add 10-minute inactivity timeout for student and staff sessions |
| [#22](https://github.com/dacayanajero/portal/pull/22) | 2026-11-24 | 2026-11-24 | Merged | Feature | Add NLP academic assistant with intent recognition and service routing |
| [#23](https://github.com/dacayanajero/portal/pull/23) | 2026-11-24 | — | Closed, unmerged | Documentation | Add capstone SDLC methodology and development evidence |
| [#24](https://github.com/dacayanajero/portal/pull/24) | 2026-11-28 | 2026-11-28 | Merged | Frontend update | Updated frontend design and functionality |
| [#25](https://github.com/dacayanajero/portal/pull/25) | 2026-11-28 | 2026-11-28 | Merged | Integration | Integrate Supabase FAQ management and contextual NLP assistant |
| [#26](https://github.com/dacayanajero/portal/pull/26) | 2026-12-04 | 2026-12-04 | Merged | Feature | Persist NLP assistant conversations in Supabase |
| [#27](https://github.com/dacayanajero/portal/pull/27) | 2026-12-04 | 2026-12-04 | Merged | Fix | Fix RTU AI Assistant shortcuts not opening chat dialog |
| [#28](https://github.com/dacayanajero/portal/pull/28) | 2026-12-04 | 2026-12-04 | Merged | UI enhancement | Redesign RTU Academic Assistant as a themed chat interface |
| [#29](https://github.com/dacayanajero/portal/pull/29) | 2026-12-04 | 2026-12-04 | Merged | UI enhancement | Use compact shared RTU AI Assistant across student portal tabs |
| [#30](https://github.com/dacayanajero/portal/pull/30) | 2026-12-04 | 2026-12-04 | Merged | Frontend integration | Integrate compatible frontend improvements without replacing existing portal functionality |
| [#31](https://github.com/dacayanajero/portal/pull/31) | 2026-12-04 | — | Closed, unmerged | UI change | Remove Services dropdown to match uploaded frontend |
| [#32](https://github.com/dacayanajero/portal/pull/32) | 2026-12-04 | 2026-12-04 | Merged | UI refinement | Refine local UI presentation while preserving main workflows |
| [#33](https://github.com/dacayanajero/portal/pull/33) | 2026-12-04 | — | Closed, unmerged | Proposed revert | Revert #32: local UI presentation refinements |
| [#34](https://github.com/dacayanajero/portal/pull/34) | 2026-12-04 | 2026-12-04 | Merged | UI correction | Remove Services dropdown |
| [#35](https://github.com/dacayanajero/portal/pull/35) | 2026-12-04 | 2026-12-04 | Merged | UI correction | Remove duplicate RTU AI Assistant buttons and keep floating chat |
| [#36](https://github.com/dacayanajero/portal/pull/36) | 2026-12-04 | 2026-12-04 | Merged | NLP enhancement | Enhance free NLP assistant with contextual portal-grounded answers |
| [#37](https://github.com/dacayanajero/portal/pull/37) | 2026-12-04 | 2026-12-04 | Merged | Fix / enhancement | Show assistant introduction when clicking Ask me mascot |
| [#38](https://github.com/dacayanajero/portal/pull/38) | 2026-12-04 | 2026-12-04 | Merged | Enhancement | Explain what the RTU AI Assistant can help with |
| [#39](https://github.com/dacayanajero/portal/pull/39) | 2026-12-06 | 2026-12-06 | Merged | Validation / fix | Enhanced login validation and role-based redirection |
| [#40](https://github.com/dacayanajero/portal/pull/40) | 2026-12-06 | 2026-12-06 | Merged | NLP enhancement | Enhance NLP assistant with appointment hours and weekend reasoning |
| [#41](https://github.com/dacayanajero/portal/pull/41) | 2026-12-06 | 2026-12-06 | Merged | Privacy hardening | Internal assistant privacy safeguards and restricted chat storage |
| [#42](https://github.com/dacayanajero/portal/pull/42) | 2026-12-07 | 2026-12-07 | Merged | Security hardening | Harden database trigger execution and chat privacy deployment |
| [#43](https://github.com/dacayanajero/portal/pull/43) | 2026-12-07 | 2026-12-07 | Merged | Lifecycle fix | Synchronize terminal requests with linked appointment lifecycle |
| [#44](https://github.com/dacayanajero/portal/pull/44) | 2026-12-07 | 2026-12-07 | Merged | Validation fix | Enforce lunch break in database booking validation |
| [#45](https://github.com/dacayanajero/portal/pull/45) | 2026-12-07 | 2026-12-07 | Merged | Policy integration | Use shared Supabase appointment policies across booking and NLP |
| [#46](https://github.com/dacayanajero/portal/pull/46) | 2026-12-08 | 2026-12-08 | Merged | Validation / enhancement | Improve portal registration, password controls, and booking availability |
| [#47](https://github.com/dacayanajero/portal/pull/47) | 2026-12-08 | 2026-12-08 | Merged | Deployment fix | Restore booking availability deployment after PR #46 |
| [#48](https://github.com/dacayanajero/portal/pull/48) | 2026-12-09 | 2026-12-09 | Merged | Capacity / validation | Defense: 150 daily appointment places and duplicate academic request prevention |
| [#49](https://github.com/dacayanajero/portal/pull/49) | 2026-12-09 | 2026-12-09 | Merged | UX correction | UX: plain-language notifications and error messages |
| [#50](https://github.com/dacayanajero/portal/pull/50) | 2026-12-09 | 2026-12-09 | Merged | Reporting / QA fix | Defense QA: reconcile release totals and automate isolated regression tests |
| [#51](https://github.com/dacayanajero/portal/pull/51) | 2026-12-09 | 2026-12-09 | Merged | SQL fix | Fix Patch 13 SQL prerequisite block syntax |
| [#52](https://github.com/dacayanajero/portal/pull/52) | 2026-12-09 | 2026-12-09 | Merged | UX enhancement | Add pickup confirmation and school ID reminder to My Requests |
| [#53](https://github.com/dacayanajero/portal/pull/53) | 2026-12-09 | — | Closed, unmerged | Proposed fix | Make saved assistant history visible and restore newest conversation |
| [#54](https://github.com/dacayanajero/portal/pull/54) | 2026-12-09 | 2026-12-09 | Merged | UX correction | Simplify duplicate request warning |
| [#55](https://github.com/dacayanajero/portal/pull/55) | 2026-12-09 | 2026-12-09 | Merged | Regression fix | Fix password recovery and authentication regression fixtures |
| [#56](https://github.com/dacayanajero/portal/pull/56) | 2026-12-10 | 2026-12-12 | Merged | Fix (title only) | Fix/student services and settings |

## 4. Verification and outstanding follow-up

| Area | Historical evidence | Follow-up to establish current readiness |
|---|---|---|
| Booking / cancellation | PR #8 reports rollback-only authenticated tests and local regressions passed | Retest against the current capacity and policy configuration in staging |
| Authentication / password recovery | PR #7 reports simulated provider cases passed; PR #55 reports targeted isolated checks | Verify current CI results and real email delivery with authorized test accounts |
| Chat and notifications | PRs #14, #26, #27, #37 and #38 describe metadata checks or targeted mock tests and pending browser scenarios | Check two-account isolation, history, realtime delivery and logout in staging |
| Database migrations / security | PRs #42–#48 and #51 contain staged SQL or catalog checks | Verify actual applied patches, grants, RLS, booking lifecycle and migration tests in staging |
| Reporting / support | [DEFENSE-QA.md](../DEFENSE-QA.md) and PR #50 describe acceptance and reconciliation procedures | Capture actual test results; verify cross-account support workflow and report totals |
| Closed-unmerged changes | PRs #23, #31, #33, #53 | Do not represent them as shipped. Check replacement PRs or current implementation where relevant |

Use [GitHub Actions](https://github.com/dacayanajero/portal/actions) for actual CI job results. GitHub Pages deployment success is not equivalent to successful functional testing. The table does not assert that historical pending items remain unresolved today; they are unverified by this documentation audit. Protect student records, credentials and personal information in screenshots and test logs.

## 5. Recommended tracking workflow

1. Record a newly observed defect in [GitHub Issues](https://github.com/dacayanajero/portal/issues) with module, reproduction steps, expected/actual behavior, severity, priority and non-sensitive evidence.
2. Investigate the root cause and link the fix branch or PR to the issue. Use a closing reference only if the PR actually resolves the issue.
3. Run targeted regression checks, review code, and test affected cross-role or database behavior on staging when applicable.
4. Record results and merge only after review. Distinguish code merged, deployment confirmed and fix verified.
5. Update this register with the source issue, PR, test evidence and verified resolution date; reopen or create a follow-up issue if the problem persists.

For historical defects, retain the retrospective record rather than creating artificial dated issues or falsely asserting test success.

## 6. Capstone evidence and source references

- [Closed pull request history](https://github.com/dacayanajero/portal/pulls?q=is%3Apr+is%3Aclosed) — development and correction chronology.
- [PR #8](https://github.com/dacayanajero/portal/pull/8) — example of documented bug correction and reported regression evidence; capture the Conversation and Files changed tabs.
- [PR #47](https://github.com/dacayanajero/portal/pull/47) — example of incident diagnosis and deployment recovery.
- [PR #50](https://github.com/dacayanajero/portal/pull/50) and [DEFENSE-QA.md](../DEFENSE-QA.md) — quality assurance and remaining verification guidance.
- [GitHub Issues](https://github.com/dacayanajero/portal/issues) and [Actions](https://github.com/dacayanajero/portal/actions) — ongoing tracking and CI evidence.

**Suggested paper figure caption:** Bug tracking and issue resolution register showing documented defects, corrective actions, linked GitHub pull requests and verification evidence for the RTU – Pasig Portal.
