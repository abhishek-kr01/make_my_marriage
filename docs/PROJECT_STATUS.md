# Project status

Phase 0 and Milestones 1A, 1B, and 2 are approved. Milestone 3 passed local verification and awaits review.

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

### 28 November 2026 — Milestone 1A wedding creation and first-visit overview

- Added persisted wedding and organizer membership schemas and migration `002-wedding-workspaces`. Creating a wedding and its first Admin membership is atomic. The unique partial membership index preserves one active wedding per account.
- Added Create or Join onboarding, conflict and confirmation states, a protected desktop and mobile workspace shell, and a dashboard backed by scoped MongoDB reads. An organizer can save or clear the optional wedding date from the overview. Organizer invitations and the rest of wedding settings remain future work.
- Sign-in, refresh, and current-account responses resolve actual membership. Dashboard access checks current session, membership, and wedding lifecycle. Recovery that first establishes mailbox ownership for an account with an active membership holds workspace access and revokes old sessions while preserving the membership. The support resolution procedure remains pending before public rollout.
- Verified the default Turbopack production build with Node 24.22.3 and npm 11.18.0 outside the Windows junction restriction. Lint, formatting, types, and the health unit test passed. The production dependency audit reported zero vulnerabilities.
- Verified fresh and repeated migrations with 17 secondary indexes across eight collections. An upgrade rehearsal from migration `001` preserved an existing account. All 26 browser tests passed on the pinned production build with isolated MongoDB and local email. Coverage includes concurrent creation, cross-wedding isolation, lifecycle restrictions, recovery holds, session restoration and responsive navigation. Additional checks verified date clearing and recovery from a dashboard load failure.
- Reviewed the latest available Stitch HTML and verified 36 onboarding and dashboard route and viewport combinations. Desktop and mobile application previews are kept in the local design directory. Hosted CI and live Resend delivery remain unverified.
- Approved and committed on `dev` as `82777a6`. The private design directory was excluded.

### 28 November 2026 — Milestone 1B organizer collaboration

- Added Admin invitations with a seven-day credential, resend rotation, cancellation, expiry, and distinct provider delivery outcomes. Migration `003-organizer-collaboration` adds the invitation, delivery, and job collections. Existing password recovery still processes its own delivery records.
- Acceptance supports new accounts, proven accounts with a matching session, and unproven accounts with fresh credentials. Claiming revokes prior sessions. An ownership conflict preserves the occupied membership slot and restricts access until authorized support resolves it. The conflict response keeps the prior wedding private.
- Added Admin and Manager roster views, separate relationship and role edits, Manager removal, and self-service leave. Membership and invitation mutations use tenant scope and serialized guards. The final Admin is protected, unfinished tasks are unassigned on membership departure, and the next protected request checks current access.
- The default Turbopack production build passed with Node 24.22.3 and npm 11.18.0 in an isolated Windows copy. Lint, formatting, TypeScript, and the health unit test passed. Fresh and repeated migrations verified 31 secondary indexes across 11 collections.
- All 33 Playwright tests passed on the production build with isolated MongoDB and the local email fixture, including seven organizer collaboration tests. Verified the shared dashboard, membership changes and revocation, cross-wedding isolation, concurrent joins and departures, account claims, invitation rotation and expiry, delivery retries, and signed webhook reconciliation.
- Reviewed 27 current Stitch HTML exports and checked 50 combinations of rendered screens and viewport widths from 320 px through 1440 px. Private desktop and mobile app captures are in the local design directory.
- Updated CI coverage for an isolated MongoDB replica set and local email fixture. Live Resend inbox delivery, the hosted recurring processor and signed webhook, and approval and verification of the ownership-conflict support procedure are outstanding before public enablement.
- Milestone 1B was approved for local commit and push to `dev`, contingent on verifying that the push will not trigger an unwanted deployment. The access hold and prior-session revocation remain in effect until the ownership-conflict procedure is approved and verified.
- Pushed the approved changes and the branch-specific Vercel deployment guard in `84c739e`. GitHub Actions run `46112813829` passed on that exact `dev` commit, and GitHub recorded zero deployments for it.

### 28 November 2026 — Milestone 2 wedding planning

- Added events with ceremony suggestions, timezone-aware scheduling, visibility, coordinator assignment, and dependency-aware deletion. Added tasks with a list, Kanban status changes, organizer assignment, overdue rules, and deduplicated checklist templates. The calendar reads dated events and tasks from the wedding workspace.
- Added a manual vendor directory and actual INR expenses with linked events and vendors, historical labels, and filterable summaries. The dashboard reads current source records. Migration `004-wedding-planning` adds the supporting indexes, including checklist deduplication and exclusive receipt attachment.
- Tested cross-wedding access boundaries, Admin and Manager planning permissions, concurrent edits and checklist application, event and vendor detachment, calendar date ranges, and expense arithmetic with an isolated MongoDB replica set.
- The pinned Turbopack production build, lint, formatting, types, the unit test, and all 36 Playwright tests passed locally. Fresh and repeated migrations verified 46 secondary indexes across 15 collections. Milestone 2 is approved for the `dev` push and hosted CI.
- Referenced current Stitch designs and verified 25 combinations of five planning screens and five viewport widths from 320 px through 1440 px. App captures and the reference list remain in the ignored local design directory.
- Private receipt association and detachment are supported for validated wedding assets. Milestone 5 adds upload, download, and file cleanup through shared private media. Resend staging checks and the ownership-conflict support procedure remain release gates.
- Pushed `d58faaf` to `origin/dev` with automatic Vercel deployments disabled for `dev`. GitHub Actions run `46125026976` passed on the exact commit. GitHub recorded zero deployments for that commit.

### 28 November 2026 — Milestone 3 guests, invitations, and RSVP

- Added event-scoped guest groups, filters, CSV preview and partial import, personalized messages, and guest and RSVP CSV reporting. Migration `005-guest-invitations` adds indexes for guest groups, invitation credentials, email campaigns, and delivery lookups.
- Added issue, preview, private link and local QR creation, manual WhatsApp sharing, rotation and revocation, login-free RSVP with companion limits and deadlines, reminder opt-out, and organizer overrides. Current dashboard and event attendance reflect valid, eligible credentials and persisted responses.
- Added invitation and manual reminder campaigns with a frozen selection, checkpointed preparation, leased jobs, provider idempotency, quotas, retry eligibility, and signed delivery reconciliation. Bulk sending requires platform approval. Live Resend delivery, the hosted webhook and recurring processor, and ownership-conflict support approval remain release gates.
- The pinned default Turbopack production build, lint, formatting, TypeScript, the unit test, and all 41 Playwright tests passed. Fresh and repeated migrations verified 58 indexes across 18 collections. The guest tests used an isolated database and local mail fixture. They cover the login-free journey, Admin and Manager permissions, credential rotation, revocation and expiration, attendee calculations, concurrent replies, partial CSV import, manual reminders, and signed provider event replay.
- Checked the Guests, Invitations & RSVP, and login-free invitation screens at five viewport widths from 320 px through 1440 px. Stitch was used as a read-only reference. Screenshots and the reference inventory remain in the ignored local design directory.
- Closeout aligned the guest and confirmed guest CSV headers, companion counts and assigned event names with the API specification. The approved bulk flow previews recipients, confirms draft-link issuance, refreshes eligibility, and confirms sending separately. The production build, lint, format check, TypeScript, the unit test and all 42 Playwright tests passed. The suite verified two distinct invitation links and delivery records in the local email fixture, with a third ineligible group excluded.
- Guests receive confirmation on the RSVP page. RSVP confirmation email is deferred and organizer-facing deadline settings remain in Milestone 6. Live Resend inbox delivery, the hosted signed webhook and recurring processor, and the approved ownership-conflict support procedure are still release gates.
- Closed on `dev` with the feature commit `91a0d8e` and two CI follow-ups. The final commit `5863536` synchronized with `origin/dev`, GitHub Actions run `46155979954` passed, and GitHub recorded zero deployments. CI now gives guest regressions their own database and exercises the recurring campaign processor explicitly.

### 28 November 2026 — Milestone 4 wedding website and livestream

- Added three wedding website themes with separate samples, inherited wedding details, editable content and typography, section toggles, contact opt-in, and a responsive organizer preview. Publication reserves one globally unique address per wedding and locks it after first publication. Changes to a published site require an explicit save. Unpublishing preserves configuration and revokes new reads.
- Public pages show published events and public streams. Personalized invitations open an invitation-scoped site and can display eligible streams even before the website is published. Guest links and cover requests reuse the current invitation, wedding lifecycle, and event checks. Organizer access is checked on every read and mutation.
- Added one YouTube configuration per event, with validation, scheduling, visibility, enable/disable, recording replacement, and an external playback link. Migration `006-wedding-website` adds website, livestream, and cover cleanup indexes.
- Added optional site cover upload to private R2 storage. Images are validated and normalized before use. Public, organizer, and invitation requests independently authorize access to the current cover. The app can run without live storage or YouTube credentials.
- The default Turbopack production build passed with Node 24.22.3 and npm 11.18.0. Lint, formatting, TypeScript, the unit test, and all 46 Playwright tests passed against three disposable databases. Fresh and repeated migrations verified six migration entries and 63 secondary indexes across 21 collections. The new tests cover concurrent slug and revision writes, cover access, guest credential revocation, Manager removal, event and stream visibility, recording replacement, and organizer and theme layouts at 320, 390, 768, 1024, and 1440 px. The storage and YouTube tests used local fixtures.
- Reviewed current desktop, tablet, and mobile Stitch designs read-only. Hosted R2 verification, real YouTube playback in staging, live Resend inbox delivery, the hosted signed webhook and recurring email processor, and approval and verification of the ownership-conflict support procedure remain release gates.

### 28 November 2026 — Reference-based application layout and typography

- Applied the supplied reference’s width hierarchy to the current app. Public content caps at 1200px and public chrome at 1320px. The dashboard, calendar, and website editor can reach 1560px, planning and guest modules 1250px, and organizers 1152px. The organizer shell keeps 24–32px desktop gutters beside a 216–240px sidebar.
- The dashboard has a separate wedding summary and metric grid, with upcoming events beside the task and expense panels on wide screens. The sample workspace follows the compact composition, and the calendar shows a side agenda when the container fits both views. Authentication, onboarding, invites, RSVP, and dialogs use dedicated widths. The role-specific Geist and Fraunces scale is recorded in `AGENTS.md`.
- Reviewed the supplied ZIP’s presentation source and current Stitch frames. The ZIP, extracted source, screenshot gallery, and measurements stay in the ignored `docs/design/` directory.
- Compared 304 baseline and 304 updated Chromium captures across 38 screens and interaction states at eight widths from 320 to 2560px. All updated layout checks passed with no page-level horizontal overflow. Lint, formatting, TypeScript, the unit test, all 46 Playwright regressions, and the default Turbopack production build passed locally.
- Applied both review fixes. Modern Minimal keeps its welcome text, cover, and story left-aligned. The mobile More menu closes on same-tab navigation and preserves the focused link when opening a destination in a new tab. Regression assertions cover both behaviors.

### 28 November 2026 — Universal layout and sizing guide

- Applied the supplied sizing guide to the existing Stitch-based UI. Standard public content uses a 1320px rail, the sample workspace can reach 1560px, and FAQs use an 896px rail. The dashboard remains capped at 1560px and the calendar, Kanban, and guest roster can use up to 1728px. Focused forms, RSVP, and wedding details keep dedicated widths.
- Refined dialog title and width, mobile navigation targets, workspace gutters, and content-based grids. Added text wrapping for enlarged interface text and documented the standards in `AGENTS.md` and the ignored design manifest.
- On 29 November, lint, formatting, TypeScript, the unit test, all 46 Playwright regressions, and the final Turbopack build passed. Chromium captured and passed 304 viewport checks across 38 screens and states, plus 27 representative checks with text enlarged to 200% at 320px, 390px, and 1280px. The local comparison includes computed widths and paired screenshots.

### 29 November 2026 — Organizer workspace layout consistency

- Unified the organizer content width, title hierarchy, header actions, and section spacing across Overview, Calendar, Events, Tasks & checklists, Expenses, My vendors, Guests, Invitations & RSVP, Wedding website, Livestream, and Organizers. Wide data views and focused controls adapt inside the common 1560px rail.
- Help & Support points to the public FAQ. Milestone 5 activates Photo gallery. Discover vendors, Reports, and Settings remain navigation placeholders.
- Verified matching title position, title size, and content width across all 11 organizer routes at eight viewport widths. All 304 responsive captures and 27 enlarged-text checks passed in Chromium. The production build, TypeScript, lint, formatting, unit test, and 46 Playwright regressions passed locally.

### 29 November 2026 — Onboarding review and correction

- The homepage routes signed-in organizers to the dashboard or back to onboarding. The dashboard shows a countdown based on the saved wedding date and its timezone.
- Wedding creation now includes a review step. Organizers can return to the form with all entered details intact and correct them before creation. The confirmation stays visible until the organizer chooses to enter the dashboard.
- After creation, the dashboard supports changing or clearing the wedding date. The broader wedding settings slice still covers editing other saved details.
- The production build, lint, formatting, the unit test, and all 47 local Playwright tests passed. Both onboarding steps passed checks at eight viewport widths and at 200% text enlargement on three representative widths.

### 29 November 2026 — UI/UX refinement approved

- The layout, typography, responsive behavior, and onboarding changes are approved. `AGENTS.md` records the shared standards for subsequent milestones. The closure commit `98c6d83` was pushed to `origin/dev` and passed GitHub Actions run `46192016276` with zero deployments.

### 29 November 2026 — Milestone 5 private media and gallery

- Added migration `007-private-media`, bucket-private uploads and downloads, quota reservations, and durable processing. JPEG, PNG, and WebP inputs are decoded, validated, stripped of metadata, and normalized to WebP. Cleanup retries cover abandoned staging files, deleted photos and albums, replaced covers, and unattached assets.
- Added organizer albums and private photos, optional event association, album covers, and gallery settings. An active gallery link and QR code let guests view permitted photos, upload to permitted albums, and submit abuse reports without accounts. Rotating or revoking the link blocks new grants. Previously issued signed downloads remain valid until their short expiry.
- Expense receipts and new website covers use the shared private media pipeline. User-owned media is scoped to the authenticated account for future profile editing.
- All 5 Playwright media tests and 47 browser regressions passed locally with isolated fixtures. Coverage includes signature enforcement, image validation, tenant isolation, link revocation, receipt and cover uploads, and all five review findings. Reviewed 24 Chromium captures across the organizer gallery, guest gallery, and receipt dialog at widths from 320px to 2560px with no document-level horizontal overflow. Lint, formatting, TypeScript, the unit test, and the Turbopack production build passed.
- Review fixes issue grants when transfers can start, reuse existing upload IDs after interrupted requests, and prevent retries of completed photos. Album views ignore late results for other selections. Storage cleanup waits for interrupted writes to settle. Guest image refresh reauthorizes the current shared link, album visibility, and asset before issuing another signed URL.
- Closed Milestone 5 after the live Cloudflare R2 development check passed. Chromium received a successful CORS preflight and uploaded a disposable gallery photo from the configured local origin. The application processed and published it as WebP, authorized the browser download, and denied an anonymous grant request. The cleanup job removed the staging file, original, and thumbnail, confirmed by R2 HEAD responses. The test used an isolated loopback database and the existing environment credentials.
- Hosted R2 browser CORS and recurring job execution, storage lifecycle and backup checks, gallery URL log redaction, real YouTube playback, actual Resend inbox delivery and signed webhook verification, and approval of the ownership-conflict support procedure remain release gates. Resend accepted the simulator request. `RESEND_WEBHOOK_SECRET` still needs configuration for webhook verification.

- Commit `2b70255` is on local `dev` and `origin/dev`. GitHub Actions run `46235115802` passed and GitHub reported zero deployments for that commit.

### 29 November 2026 — Milestone 6 settings, reports and platform operations

- Added Wedding Settings for title, partner names, wedding date, city, time zone and other editable details. Existing timed events require schedule review before a time zone change. Metadata edits retain the wedding ID, historical records and published website slug. Added wedding images, RSVP policy, custom categories, and Admin completion and deletion.
- Added personal profile and photograph settings, reauthenticated password changes with session revocation, and account deletion with last-Admin protection. Migration `008-settings-operations` supports durable account and wedding cleanup. Retention deadlines restrict workspace and guest access without automatically deleting wedding records.
- Added private, filterable planning reports, a printable schedule, server-side Places discovery, support and abuse intake, public pre-release privacy and terms pages, and PWA installation assets. Platform operations use a short-lived operator session separate from ordinary workspace access. They cover quotas, suspension and restoration, usage, and report resolution.
- Verified locally with 55 passing Playwright tests and 3 passing unit tests. The browser suite checked metadata edits and slug stability, time zone conflicts, scoped CSV exports, password revocation, last-Admin protection, account and wedding cleanup, operator authorization, abuse resolution, and invitation revocation after restoration. Chromium captured 48 layouts across six screens at eight widths and checked each with text enlarged to 200% at 390px. Verified service-worker registration, manifest, and both install icons in Chromium. Lint, formatting, TypeScript and the Turbopack production build passed.
- Hosted verification and final decisions remain release gates. These include browser CORS on hosted origins, recurring lifecycle and storage jobs, storage retention and backup/restore, gallery URL log redaction, verified Places usage and attribution, YouTube playback, Resend inbox delivery and the signed webhook, the ownership-conflict support procedure, and approval of privacy, terms, and retention policies. A server-side `GOOGLE_PLACES_API_KEY` and `RESEND_WEBHOOK_SECRET` are still missing in the current development environment. `SUPPORT_EMAIL` optionally enables the mail link on Help & Support.
- Milestone 6 is approved. Production readiness is the next phase, with provider, hosting, recovery, and policy checks required before release.
