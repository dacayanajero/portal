# Enhanced Login Validation and Role-Based Redirection

The existing Student/Staff tabs and Supabase sign-in remain. The login form now requires a valid email address (legacy test account-number aliases remain supported by the adapter, not the public email form).

- Missing email, malformed email, missing password and unchecked privacy consent show a centered dialog and retain field-level errors.
- Invalid credentials are generic. Provider errors for unverified email, rate limiting, connectivity, inactive accounts and failed cleanup have dedicated messages; raw provider errors are not displayed.
- Only after password authentication and a server-validated user/profile lookup is an active role checked. Admin uses the Staff portal. On mismatch, sign out the newly created local session before exposing the appropriate destination. A sign-out failure does not expose the role or open a dashboard.
- Proceed switches the login tab, keeps the email, clears the password, and resets privacy consent. Cancel stays on the current tab. No automatic privileged access or password replay.
- Correct login shows a success dialog with Continue or automatic redirect; session validity is checked before dispatching the existing dashboard event. The 10-minute inactivity behavior remains in accounts.js. Session expiration uses the same modal.
- Native dialog provides modal focus management, Escape, backdrop, mobile sizing, and reduced-motion support.

## Verification

Run `npm run test:login` for mocked Supabase adapter tests and `npm run test:login:browser` after `npm ci` and `npx playwright install chromium` for browser interaction coverage. Also run the existing password recovery and layout tests. Manually use disposable Student and Staff test accounts against the deployed Supabase project before merging; verify wrong-role sign-in does not open either dashboard and that direct staff data requests are rejected for students by database RLS. No database migrations or live data changes are included. Existing backend RLS and protected profile-role assignment remain essential; frontend checks alone are not authorization.
