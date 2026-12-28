# Admin panel setup

## Features

The admin panel is integrated into the existing React app at `/admin/login` and `/admin`. It uses the existing Node/Express services, Firebase Authentication, MongoDB, Redis, and Razorpay integration.

- Firebase ID-token admin login backed by active MongoDB admin roles and a separate HTTP-only Redis session cookie.
- Live dashboard totals and charts for registrations, revenue net of processed refunds, subscriptions, saved AI feature records, provider requests, token use, and estimated AI costs.
- Paginated, searchable user profiles, subscription filters, account history, audited credit changes, suspension/reactivation, and history deletion.
- Subscription plan management, manual user entitlement adjustments, and an adjustment ledger separate from Razorpay payment records. Existing purchases remain one-time coin-pack payments; the platform does not implement recurring Razorpay billing.
- Read-only verified payment records plus a Super Admin-only full refund request for a successful payment. A refund is stored separately; the original payment document is never edited. One refund request is allowed per payment. Unconfirmed Razorpay outcomes are locked for manual provider reconciliation rather than retried automatically.
- Support, feedback, and complaint inbox with status/reply; published user announcements; platform maintenance controls.
- AI module controls, daily request limits, provider usage logs, token counts, latency, sanitized error codes, and estimated costs. Prompts, user content, API keys, payment signatures, and Firebase tokens are not included in admin responses.
- Paginated admin audit logs for important account, credit, subscription, refund, AI, support, notification, and settings actions.

The AI provider currently used by the project is Groq. Token counts are sourced from provider response metadata; if a response lacks usage metadata, its recorded token counts and estimated cost are zero. Configure input/output rates in INR per million tokens in AI Management before treating cost estimates as meaningful. A daily request limit of zero means unlimited. Refunds do not change the original payment document. If the payment's credits were granted, a full refund is permitted only when the user's current balance covers the full grant; those credits are reserved and separately audited. They are restored if Razorpay explicitly reports failure. Uncertain provider outcomes retain the reservation and require manual reconciliation; the panel will not retry and risk a duplicate refund.

## Configuration

Keep the existing `MONGODB_URL` and `REDIS_URL` configuration for the services. The auth service and billing service must connect to the same MongoDB database. Razorpay refund requests require `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` to also be available to the auth service; the credentials are only used server-side and are never returned by admin APIs.

- Set `GOOGLE_APPLICATION_CREDENTIALS` to the absolute path of the Firebase service-account JSON file, or provide Application Default Credentials in the runtime.
- For local backward compatibility only, if that variable is unset, the auth service uses `backend/services/auth-service/serviceAccountKey.json` when present. Keep that credential file out of source control and never serve it to the frontend.
- `BOOTSTRAP_SUPER_ADMIN_UID`: temporarily set this to the Firebase UID of the account being provisioned for the one-time bootstrap command.
- `FRONTEND_ORIGIN`: allowed frontend origin for gateway CORS (defaults to `http://localhost:5173`).
- `VITE_API_BASE_URL`: frontend API base URL (defaults to `http://localhost:8000`).
- Set `NODE_ENV=production` in production so auth cookies use the `Secure` flag. Serve the frontend and gateway over HTTPS.

No admin email address, password, or Firebase token is embedded in application code. Admin membership is created only by the bootstrap command or a trusted database operator.

## Create the first Super Admin

1. Create the person's Firebase account through the normal trusted Firebase process and obtain its Firebase UID from Firebase Authentication.
2. Configure `MONGODB_URL`, `GOOGLE_APPLICATION_CREDENTIALS` (or local ADC), and `BOOTSTRAP_SUPER_ADMIN_UID` in the auth-service runtime environment.
3. From `backend/services/auth-service`, run:

   ```powershell
   npm run bootstrap:admin -- <FIREBASE_UID>
   ```

   The command confirms the passed UID matches `BOOTSTRAP_SUPER_ADMIN_UID`, verifies that the Firebase account exists, and refuses to run if any admin record already exists.
4. Remove `BOOTSTRAP_SUPER_ADMIN_UID` from the runtime environment after successful provisioning. Sign in at `/admin/login`.

The command is deliberately one-time. Additional admins require a trusted operator to provision an `admins` record with a Firebase UID, role (`admin` or `super_admin`), and `active: true`. Do not grant roles based on self-service registration or email address.

## Database changes

The services create/use the following collections in the shared MongoDB database:

- Existing collections: `users`, `payments`, `interviews`, `resumes`, and `roadmaps`.
- Admin security/operations: `admins`, `adminaudits`, `credittransactions`, `adminrefunds`.
- Entitlements: `subscriptionplans`, `usersubscriptions`, `subscriptionadjustments`.
- Platform operations: `supporttickets`, `announcements`, `platformsettings`.
- AI telemetry: `airequestlogs`, `aiusagecounters`.

Mongoose creates the declared indexes at service startup. Existing user documents gain optional status, suspension metadata, total credits-used, and last-login fields as updated. Existing payment documents remain intact. The billing service creates a Starter plan (`INR 199`, 300 credits, no expiry) only when the plan catalog is empty.

Redis stores separate `admin-session:<id>` keys, user session state, account suspension flags, the user credit cache, and the maintenance-mode cache. Admin sessions expire after eight hours. Platform maintenance settings are persisted in MongoDB and cached in Redis for gateway enforcement; keep Redis available and persistent in production. AI-service gates also check the persisted MongoDB setting.

## Smoke tests

1. Sign in at `/admin/login` with an unprovisioned Firebase account and verify access is denied. Verify a regular user session cannot access `/api/admin/me`.
2. Sign in as Super Admin and compare dashboard metrics with the database. Confirm AI request and token totals change after feature calls.
3. Search users by name, email, and Firebase UID; try status, plan, sort, and pagination filters. Open a user profile and review activity, credits, and payment records.
4. Add, deduct, set, and bonus credits with a reason. Repeat a request with the same idempotency key and try to deduct more than the balance.
5. Suspend a test user and verify Firebase reports the account disabled and protected gateway requests reject the existing session. Reactivate and confirm access returns. Verify self-suspension and last-Super-Admin protection.
6. Create/edit/deactivate a plan and change a test user's entitlement. Verify a manual change creates an adjustment record without editing payment history.
7. Submit support/feedback/complaint requests as a user, update/reply as admin, then publish and unpublish an announcement.
8. Disable each AI module, set a small daily limit, and test the affected feature. Confirm blocked requests are logged and users cannot spend credits for disabled features. Re-enable modules and restore test settings.
9. Enable maintenance mode and verify protected gateway and AI endpoints return a maintenance response; support submission and admin access remain available. Disable maintenance afterward.
10. For refund testing, use Razorpay test-mode credentials and a successful test payment. Initiate one full refund as Super Admin; verify the refund appears separately, any unspent purchased credits are reserved, and the original payment record remains unchanged. Try the refund with an insufficient credit balance and verify it is blocked before Razorpay is called. A second request must be rejected. If Razorpay explicitly fails, verify the credit reservation is restored. Test uncertain provider responses only in a controlled environment and reconcile them in Razorpay.
11. Review admin activity logs for account, credit, plan, subscription, refund, support, announcement, and AI/settings changes. Sign out and verify `/api/admin/me` rejects the session.

Run `npm run build` from `frontend`; run targeted ESLint for changed frontend files and `node --check` for changed backend JavaScript files. Live integration testing requires configured Firebase, MongoDB, Redis, Groq, and (for refund tests) Razorpay credentials.
