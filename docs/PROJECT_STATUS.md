# Project status

Phase 0 is complete and approved. The scaffold, public homepage, and core organizer account flows are implemented. Milestone 1A is the current implementation slice.

## Delivered

### 26 November 2026 — Phase 0 scaffold

- Set up the npm-managed Next.js App Router application with TypeScript, Tailwind CSS, local fonts, and a light brand palette.
- Added a branded home, error and 404 pages, and the `/api/health` process liveness endpoint. The scaffold runs without external services or credentials.
- Set up GitHub Actions validation and the initial Vitest and Playwright coverage.
- Commit `728a751`.

### 26 November 2026 — Public homepage

- Built the responsive homepage from the desktop and mobile Stitch designs using the approved V1 scope.
- Added the sample wedding workspace, planning feature previews, Royal Traditional, Modern Minimal and Floral Romance theme previews, a sample RSVP, a private gallery mockup, and FAQs.
- The homepage uses illustrative figures and links to the sample workspace. Support contact and legal pages are pending.
- Commit `e349806`.

### 26 November 2026 — Organizer accounts and sessions

- Added organizer signup, sign-in, sign-out, and a protected welcome page. The homepage links to signup and sign-in.
- Adapted the Stitch desktop and mobile sign-in designs, including validation, invalid credentials, and loading states. Signup shares the same responsive account layout and form styling.
- Added MongoDB-backed users, sessions, and rate limits. Authentication uses Argon2id passwords and rotating HTTP-only session cookies.
- Signup and password reset enforce an 8–128 character password policy.
- Wedding creation and onboarding, organizer invitations, role-based access, and the dashboard foundation are pending.

### 26 November 2026 — Organizer password recovery

- Implemented the Stitch desktop and mobile recovery screens, including email entry, inbox confirmation, password reset, and invalid-link states.
- Added encrypted queued email delivery, short-lived single-use reset links, and session revocation when the password changes.
- Verified the recovery flow against a local email test server. Live delivery still needs Resend credentials, a verified sender, webhook configuration, a recurring job processor invocation, and a real inbox test. Public signup remains pending those deployment checks.
- Recovery currently uses an account-only delivery collection. The shared `email_deliveries` and `jobs` schemas remain to be implemented for organizer and guest email, including compatibility for existing recovery records.
- Account and recovery implementation commit `5a85b77`.

### 27 November 2026 — Repository layout, account indexes, and session fixes

- Aligned account code with the documented layout. Auth UI stays in `src/features`, with services, persistence, jobs, and the Resend adapter under `src/server`.
- Applied migration `001-organizer-accounts` to the database configured in the workspace `.env`. Verified the migration ledger and all 12 indexes across 6 collections. Each deployment database needs the migration before account access is enabled.
- Signed-in visitors are redirected away from the sign-in and signup forms. Signing out updates other open welcome tabs. Session refresh is coordinated across tabs, avoids replaying an uncertain request, and honors rate-limit retry timing.
- Verified recovery from a development index initialization failure without a restart. All 21 browser tests passed against isolated MongoDB and local email services, along with lint, formatting, type checking, unit tests, and the production build.
- Commit `c8588bc`.

### 28 November 2026 — Phase 0 reconciliation and foundation verification

- Protected the local design directory in Git and repository checks. Reconciled the V1 product decisions, API, database design and local prompts. Added the [implementation roadmap](IMPLEMENTATION_ROADMAP.md).
- Aligned account and processor JSON success responses with the `data` envelope. Updated clients and tests. Matched the latest available Stitch account references for desktop form-left placement, the form-first mobile layout, signup and conflict actions, recovery timing, and the password-updated screen. Reviewed current desktop and mobile login renders and checked 54 route and viewport combinations for fit and account panel placement.
- Added an ordered migration registry and kept migration `001` intact. Verified a fresh isolated run and an idempotent rerun with one ledger entry and 12 secondary indexes across six collections.
- Made recovery quota reservations atomic with the delivery record. Same-window retries reuse the reservation. Recorded compatibility requirements for the shared email and job schemas. Those schemas and wedding membership workflows are future slices.
- Lint, formatting, types, the health unit test, and all 24 Playwright tests passed. The latest account UI passed against a Webpack production build using an isolated MongoDB replica set, installed Chrome, and a local email fixture. The 22-case foundation suite also passed against the pinned default production build before the final Stitch UI update. CI now configures the full suite for `dev`, `main`, and pull requests. GitHub execution remains to be verified after review.
- A clean strict-peer install under Node 24.22.3 and npm 11.18.0 passed, and the production dependency audit reported zero vulnerabilities. Revalidated the default Turbopack production build after the final Stitch UI update using those pinned versions in an isolated Windows copy without app credentials. Within the sandbox, its junction creation failed and the Webpack production build passed. Live Resend delivery, the hosted job schedule, and production rollout remain pending.

## Next milestone

The [Milestone 1](SYSTEM_DESIGN.md#16-implementation-sequence) exit criterion is that two authenticated organizers can securely share one wedding workspace.

Implement wedding creation, onboarding, and the protected first-visit dashboard in Milestone 1A. Review ownership-conflict support procedures before enabling public workspace access or organizer invitation acceptance.
