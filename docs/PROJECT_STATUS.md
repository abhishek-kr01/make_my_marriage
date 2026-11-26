# Project status

The Phase 0 scaffold, public homepage, and core organizer account flows are implemented. Milestone 1 is in progress.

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
- Wedding creation and onboarding, organizer invitations, role-based access, and the dashboard foundation are pending.

### 26 November 2026 — Organizer password recovery

- Implemented the Stitch desktop and mobile recovery screens, including email entry, inbox confirmation, password reset, and invalid-link states.
- Added encrypted queued email delivery, short-lived single-use reset links, and session revocation when the password changes.
- Production email activation still needs a verified Resend sender, webhook configuration, and a recurring job processor invocation. Public signup remains pending those deployment checks.
- Recovery currently uses an account-only delivery collection. The shared `email_deliveries` and `jobs` schemas remain to be implemented for organizer and guest email, including compatibility for existing recovery records.

### 27 November 2026 — Repository layout and account indexes

- Aligned account code with the documented layout. Auth UI stays in `src/features`, with services, persistence, jobs, and the Resend adapter under `src/server`.
- Added a versioned migration for production account indexes. Apply it to the target database before enabling account access there.

## Next milestone

The [Milestone 1](SYSTEM_DESIGN.md#16-implementation-sequence) exit criterion is that two authenticated organizers can securely share one wedding workspace.
