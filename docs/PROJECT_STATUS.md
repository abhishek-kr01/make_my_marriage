# Project status

Make My Marriage is complete. Hosted acceptance and final quality assurance are closed with the owner's approval and accepted verification limitations. See the latest checkpoint below.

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

### 29 November 2026 — Production readiness and verification

- Milestone 6 commit `b49709d` and CI fixture isolation fix `47abf4c` are on `origin/dev`. GitHub Actions run `46255537501` passed. The remote matched local `dev` and had zero deployments for the verified commit.
- The readiness review mapped 158 API methods and paths to application handlers. It added browser protection headers, permission-based vendor search, and accessible labels for account and template controls. Local organizer and RSVP checks passed in Chromium, Firefox, and WebKit over HTTPS, and seven Axe scans reported zero WCAG A/AA rule violations. The production dependency audit reported zero advisories.
- Applied and reapplied all eight migrations in an isolated restore database. Verified representative tenant records and relationships. A live development R2 object copy and restore passed checksum and cleanup checks.
- Launch remains gated on the hosted provider checks, staging performance and native device verification, approved policies and support procedures, and the hosted backup and recovery drills. See the [production-readiness report](PRODUCTION_READINESS.md) for the setup checklist, evidence, and release sequence.

### 29 November 2026 — Individual and bulk guest invitation review

- Added confirmed individual invitation email and resend from Guest details, with the destination, current RSVP, and latest email outcome. Resends use the current link and preserve the RSVP. Existing sharing, QR, rotation, revocation, and delivery history remain available.
- Selected guests, category-filtered selections, and Send All use the existing campaign worker and quotas. Ordinary invitation sends skip recipients with a queued or previously sent invitation for the same address and link. Deliberate resend requires the current delivery outcome, and tenant checks continue to apply.
- All 52 Playwright Chromium regressions and 3 unit tests passed. The new checks covered the confirmation dialog at 390px and 1440px, same-link resend, idempotent retries, concurrent individual and selected sends, category selection, Send All repeat protection, and cross-wedding access denial. Lint, TypeScript, formatting, and the Turbopack production build passed.
- Email checks used the local fixture, including signed delivery reconciliation. Live Resend inbox delivery, hosted webhooks, and hosted recurring processing remain release gates.
- Follow-up simplified Add Guest to a name and optional email, with the other fields under Additional details. Send invitation is visible on guest rows and handles missing email, event assignment, and draft link creation in one dialog. The seven guest browser regressions, three unit tests, lint, formatting, TypeScript, and the Turbopack build passed again. The send and resend browser checks used the local email fixture.

### 29 November 2026 — Guest roster and manual RSVP reminder approval

- Add Guest shows name and optional email and phone, with other fields under Additional details. Potential matches are advisory and tenant-scoped. Same-name recipients and shared contacts retain independent guest IDs and private invitation links.
- Guest names open Details with contact information, event assignments, RSVP, and paginated delivery history. The roster uses one send action and an overflow menu with independent link, invitation email, and RSVP states.
- Added individual reminder and RSVP responses bulk entry points using the existing campaign service. Campaign previews identify real recipients and skip reasons. Manual reminders block in-flight or uncertain deliveries and repeat sends for 24 hours after provider acceptance. Guest RSVP remains login-free, and organizer acceptance retains email verification.
- Passed 54 Chromium regressions, including 9 guest tests, and 3 unit tests. Checked the roster at all eight prescribed widths and exercised keyboard open, Escape and focus restoration for the row menu. Tests covered same-name records, intentional duplicate creation, event preservation, quotas, reminder opt-out and cooldown, overlapping campaigns, and signed delivery reconciliation. Lint, formatting, TypeScript and the Turbopack build passed.
- Email verification used isolated local fixtures. Live Resend delivery, hosted webhook and job processing, and the other production-readiness gates remain open.

### 29 November 2026 — Invitation delivery and workspace access audit

- Investigated mixed organizer email outcomes using read-only aggregate development records. The four failed deliveries each stopped after one attempt. Their original provider rejection reasons were not recorded. The configured recovery, organizer and guest senders all use the Resend test domain. Two official simulator requests returned HTTP 200.
- Added provider failure classification and safe operational guidance across email flows. Permanent provider rejections stop automatic retries, and ambiguous invitation delivery requires review. Organizer status returns to queued during retry backoff.
- Confirmed an active ownership-conflict hold in development. The protected state now links to the support form. The approved hold, membership slot, session revocation and tenant privacy protections remain in effect.
- The delegated review and focused rereview closed the identified issues in bulk recipient confirmation, cancellation during an uncertain send, organizer resend fencing, permanent failure recovery, and the provider fixture. Restored the documented HTTP 200 response for campaign cancellation.
- Verified a disposable live R2 gallery upload, WebP processing, authenticated download, anonymous request denial, and deletion of staging, original and thumbnail objects. MongoDB answered a development ping. The isolated audit verified organizer and guest RSVP flows in Chromium, Firefox and WebKit, found no violations across seven Axe scans, and restored representative tenant records with all eight migrations reapplied.
- Passed 61 Chromium regressions across core workflows, settings, guests, websites and media, and 5 unit tests. Lint, formatting, TypeScript, the Turbopack production build and the production dependency audit passed. Live inbox delivery, hosted webhooks and scheduled processing, Places billing and credentials, and the existing policy, support and recovery approvals remain release gates.

### 30 November 2026 — Responsive layout and keyboard refinement

- Applied the sizing guide across the public marketing, focused account and guest, and organizer workspace layouts. The public information pages now use the focused rail and a wrapping header. Settings adapts its section navigation and field columns to the available workspace width.
- Fixed enlarged-text overflow in unavailable invitations, organizer loading states, task and organizer view controls, the printable schedule filters, and the profile photo control. Added skip links to the homepage and organizer shell. The mobile More panel opens with focus inside and restores focus on Escape. It also holds secondary shortcuts when the bottom bar lacks room for readable labels. On short viewports the workspace top bar scrolls with the page.
- The final production build passed 552 Chromium layout checks across 46 screen states, including the eight standard widths, landscape, breakpoint transitions and representative 200% text checks. No page-level horizontal overflow was detected. Five representative screens passed narrow-width smoke checks in Firefox and WebKit. Five Axe scans and keyboard checks passed locally.
- Lint, formatting, TypeScript, the Turbopack production build and five unit tests passed. All 62 Chromium regressions passed with isolated fixtures, and all 26 public, planning, and workspace navigation regressions passed again after the final mobile navigation adjustment.
- A throttled mobile lab run measured LCP at 1.30 seconds for home and 0.85 seconds for sign-in, with CLS at 0.059 and 0.084 respectively. Physical devices, screen readers, field Core Web Vitals, and hosted release checks remain unverified for this change.
- Follow-up review fixed clipping inside populated printable schedule date fields. Chromium verified every date segment at all eight standard widths and at 320px and 390px with 200% text. Date filtering and print layout passed on the rebuilt app.

### 30 November 2026 — Milestone 7 hosted acceptance in progress

- Verified public availability and exercised isolated hosted workflows for accounts, the dashboard, planning, guest RSVP, reports and website publication. Tracked development was at `d509718`. The live homepage lacked its skip link, and Vercel source metadata is required to confirm the deployed revision.
- Hosted email rejected approved test recipients under the Resend test-sender policy. Hosted R2 issued upload grants but Chromium reported a missing allow-origin header on the upload preflight. Milestone 7 remains open for provider correction and recheck, deployment identification, and scheduler and webhook verification. See the [hosted acceptance evidence](PRODUCTION_READINESS.md#milestone-7-hosted-acceptance).
- Prepared a 15-minute Vercel Schedule for the existing authenticated background-job route. The Vercel configuration schema and all 10 local organizer and password-recovery browser regressions passed. Schedule activation and hosted execution remain pending. Hobby jitter means password recovery still cannot rely on the schedule to retry before a link expires.
- Google Places and RSVP confirmation emails remain deferred.

### 1 December 2026 — Milestone 7 scheduler configuration revalidated

- Reviewed the pending hosted acceptance notes and scheduler configuration. Vercel schema validation, ESLint, formatting, TypeScript, the default Turbopack production build, five unit tests and ten organizer and password-recovery browser tests passed. Browser tests used isolated MongoDB and email fixtures.
- Hosted deployment identity, schedule activation and execution, Resend delivery and webhook reconciliation, and R2 upload and cleanup still require verification. The 15-minute Hobby jitter remains a release consideration for retries on expiring links.

### 1 December 2026 — Organizer acceptance and application feedback follow-up

- Separated invitation-bound registration, sign-in and explicit mailbox claiming. Registration cannot silently reset an existing account or hold its workspace. Kept the established hold for intentional claims that conflict with an occupied membership. Removed the sample wedding panel from the organizer invitation route.
- Bound protected screens to the organizer account as well as the applicable wedding. Verified separate organizer and guest credentials using the same email in two weddings. Organizer removal preserves the guest’s link and RSVP. Guest link revocation preserves organizer access.
- Replaced persistent temporary confirmations with shared Sonner notifications. Kept validation, actionable failures, security guidance, RSVP results, upload state and email history in context. Email labels distinguish queued work, provider acceptance, confirmed delivery and failure.
- The delegated review confirmed four fixes. Invitation passwords use the shared Unicode limit. A mailbox-claim hold directs the recipient to support. Campaign actions keep failures with the selected campaign. Website revision recovery keeps the instruction to review retained edits inside the editor or dialog.
- The session-refresh test was applying its one-second deadline to the healthy post-login refresh as well as the intentionally stalled request. The test now restores the normal deadline for the healthy phase and deliberately delays that response beyond one second. All eight repeats passed on two Chromium workers. Session refresh timing and replay protection in the application are unchanged.
- The final default Turbopack build, lint, formatting, TypeScript, five unit tests and 64 Chromium regressions passed. Browser tests used disposable MongoDB, email and storage fixtures. Verified all eight standard widths for organizer screens and the toast at 320px with 200% text. The production dependency audit reported zero vulnerabilities.
- The project owner reported successful hosted guest email and RSVP and organizer email delivery. The revised organizer flow and notifications await approved deployment and hosted acceptance. The original workspace incident cannot be attributed to a specific membership without its invitation and membership state. The ownership-conflict support procedure and existing hosted release gates remain open.

### 1 December 2026 — Protected production branch workflow

- GitHub’s renamed `main` branch is the default at `816b4d0`. Development continues from that commit on a new `dev` branch. GitHub protection requires a pull request, an up-to-date branch with the `validate` check passing, and resolved conversations on `main`. The required reviewer count is zero during solo development. Force pushes and deletion are blocked, including for administrators.
- The workflow checks that production PRs originate from this repository’s `dev`. The Vercel configuration permits automated Git deployments from `main` only. The repository configuration reaches production through an approved PR. Existing hosted release considerations still apply.

### 1 December 2026 — Hosted acceptance resumed on `455b2d7`

- Hosted R2 upload, WebP processing, authorized download, access revocation and cleanup of all three fixture objects passed. The production owner reported two completed schedule runs. The fixture cleanup was observed without manually invoking the worker. Hosted organizer and guest emails, manual reminders and password recovery reached delivered status. Seven signed delivery events were applied in the hosted database. The hosted invitation toast and inline duplicate feedback passed in Chromium.
- A hosted password reset succeeded and rejected replay. The new Manager accepted the emailed invitation, reached the workspace, refreshed the session, and was denied the Admin-only endpoint. Changing guest link access did not affect organizer access, and leaving as an organizer preserved the guest RSVP. The existing Admin accepted the emailed invitation, reloaded the dashboard, passed the Admin-only permission check, and reached the dashboard after forced session refresh on the targeted rerun.
- The follow-up passed hosted **Log in** after Admin invitation acceptance and verified real playback in the invitation-only YouTube player. A Vercel schedule log showed an automatic HTTP 200 worker request, and MongoDB showed nine jobs advance. All 24 scoped R2 prefixes were empty, but disposable account and wedding rows and lifecycle jobs remain queued. Milestone 7 stays open for terminal database cleanup. See [hosted acceptance results](PRODUCTION_READINESS.md#milestone-7-hosted-acceptance).
- Policy approvals and the ownership-conflict support procedure remain Milestone 8 requirements. The later Milestone 8 decision removed the backup and restore drill from completion scope. Google Places and RSVP confirmation emails remain deferred.

### 1 December 2026 — Bounded lifecycle cleanup ready for review on `dev`

- Lifecycle cleanup handles up to eight phases or eight seconds per invocation with the existing 40-record phase cap. Lease checks, scoped changes and phase checkpoints share a transaction. Retries back off with recorded attempt and error metadata. The 15-minute schedule, email and media processors, and existing migration history are unchanged.
- All five isolated lifecycle integration tests and five existing unit tests passed. An eight-phase run in an 80-job queue took 143 ms. A deliberately stalled MongoDB claim stopped the worker after 7.51 seconds and left its child rows and checkpoint intact. These are local measurements. Milestone 7 remains open for approved release and terminal hosted cleanup verification.
- The default Turbopack production build and 18 Chromium regressions passed with isolated MongoDB, email, and storage fixtures. Coverage includes account and wedding deletion through the scheduled route, organizer collaboration, recovery retries, and late media cleanup.

### 2 December 2026 — Final lifecycle cleanup review

- The delegated review found two issues. The lifecycle worker now uses a dedicated MongoDB client with a two-second socket timeout and closes it at the run deadline. If writing retry metadata fails, the job keeps its existing lease and the worker can continue with other due jobs. The delegated re-review cleared both findings.
- The isolated 80-job fixture processed eight phases in 110 ms. A deliberately stalled claim returned in 2.04 seconds and a stalled commit in 2.55 seconds. Both preserved the child record and checkpoint in the failure cases. Existing jobs still use the same checkpoints, and no database migration is required.
- Final validation passed five unit tests, seven replica-set integration tests, and the complete 64-test Chromium suite. The session-refresh test now waits for the authenticated page before clearing its access cookie, keeping its stalled-refresh and no-replay assertions intact. The default Turbopack build, lint, formatting, and TypeScript checks passed. Milestone 7 remains open for release approval and terminal hosted cleanup evidence.

### 2 December 2026 — Milestone 8 readiness audit

- Release PR #2 is deployed at `5f2235f`. CI, custom domain and health passed. An automatic scheduled run advanced a fixture wedding, and all 24 scoped R2 prefixes were empty at the latest check. Terminal removal of the eight disposable accounts, four weddings, dependent rows and matching jobs remains open in Milestone 7.
- The initial **Milestone 8 — Final Quality Assurance & Project Completion** audit identified data safety, recoverable database and media backups, privacy and support decisions, and targeted final checks. No implementation began. Google Places and RSVP confirmation emails remain deferred. See the [readiness audit](PRODUCTION_READINESS.md#milestone-8-readiness-audit).

### 2 December 2026 — Milestone 8 plan approved, start gated on hosted cleanup

- The read-only 01:07 IST check found all eight disposable accounts, four weddings, and 12 lifecycle jobs still in progress. The 01:03 IST automatic run advanced an account job to its final phase and reduced the scoped session count from 19 to 18. All 24 fixture R2 prefixes remained empty. No cross-tenant fixture memberships or jobs targeting non-deleting roots were found. Milestone 7 remains open for terminal cleanup verification.
- The Milestone 8 order was approved. The initial proposal for a separate routine development database was superseded by the shared Atlas decision below.

### 2 December 2026 — Shared Atlas decision for Milestone 8

- Routine local development and the deployed application will use the existing single Atlas database. The initial Milestone 8 plan was to verify read-only local access, reject the shared target in automated tests and destructive rehearsals, and prevent implicit writes such as index initialization. The final decision below supersedes the provisional credential and recovery requirements. Application code, environment configuration, and hosted resources were left unchanged.
- Milestone 7 remains open for terminal hosted cleanup. The shared-database decision revises only the Milestone 8 plan.

### 2 December 2026 — Milestone 8 shared Atlas safeguards

- The 01:39 IST hosted snapshot still showed eight disposable accounts, four weddings, and 12 fixture jobs, with at least 75 phases remaining. Scoped sessions decreased from 18 to eight. All 24 fixture R2 prefixes were empty on the latest storage check. Milestone 7 stays open for terminal cleanup and orphan checks.
- Milestone 8 began in parallel. The initial implementation added a local read-only role and Vercel system-variable checks. The final decision below replaces those restrictions and keeps fixture and migration isolation.
- Local verification passed 11 unit tests, seven replica-set integration tests and all 64 Chromium cases, including the website and media rerun after correcting the synthetic signing fixture. The default Turbopack build, TypeScript, lint and formatting passed. Both guarded commands rejected a synthetic Atlas target before startup. An isolated repeat of the migration command skipped all eight applied entries. No production migration was needed or performed.

### 2 December 2026 — Milestone 8 final scope and existing local connection

- The app uses the configured MongoDB URI and credentials directly. Normal local actions can still write to shared Atlas. Automatic collection and index initialization remain off for shared Atlas. The browser and lifecycle suites and default migration command require explicit loopback fixtures. Shared migrations retain approval and target verification. No migration is required for these changes.
- The existing Vercel and provider configuration stays in place. Automated browser checks use local mail and storage fixtures with synthetic credentials and per-run secrets. Dedicated backup setup and recovery drills are outside project completion scope. Production recovery capability remains unverified.
- At 01:52 IST, the eight disposable accounts, four weddings, 12 lifecycle jobs and scoped child records remained. Automatic runs advanced fixture work through 01:48 IST, and six scoped sessions remained, down from eight. All 24 fixture R2 prefixes were empty. The audit found no recorded fixture failure, cross-tenant fixture membership or cleanup job targeting a non-deleting root. Milestone 7 stays open for terminal cleanup verification.
- Remaining Milestone 8 work covers targeted functional and security checks, job and error handling, performance, accessibility and mobile usability, policy and ownership-conflict approval, documentation and final deployed verification. Google Places and RSVP confirmation emails remain deferred.

### 2 December 2026 — Milestones 7 and 8 QA checkpoint

- The interrupted local run finished successfully. Nine unit tests, seven isolated MongoDB integration tests and 64 Chromium browser tests passed, along with the production build, TypeScript, ESLint and formatting. Three test or migration entry points rejected a synthetic Atlas target before connecting. No migration or production write was needed.
- Read-only hosted checks passed for the custom domain, health, public pages, PWA endpoints, anonymous API access boundaries and sampled security headers. Mobile emulation passed the public layout and basic keyboard smoke. Actual phone, assistive-technology and final approved deployment checks remain pending.
- Milestone 7 stays open. The 02:10 IST audit saw the same eight accounts, four weddings and 12 fixture jobs, with no recorded fixture failures or cross-tenant fixture memberships. The broader queue advanced through 02:03 IST. The latest scoped R2 audit remains clear. Milestone 8 stays open for approval of the policy and ownership-conflict procedure and the outstanding verification documented in [Production readiness](PRODUCTION_READINESS.md#2-december-2026-final-qa-checkpoint).

### 2 December 2026 — Public SEO and sharing metadata

- The home, about, support, privacy and terms pages now use their own descriptions and production canonical URLs. LinkedIn and other Open Graph consumers receive `website` metadata and a branded 1200 × 630 PNG. Twitter receives a large-image card. Product pages omit article publication timestamps. The public sitemap lists these five pages.
- Organizer, wedding, invitation, gallery, account and sample theme routes keep generic metadata and are excluded from the sitemap. Sharing tags never use wedding data, guest information, private imagery or link credentials. The change leaves access policy and page behavior in place.
- Local production-mode tests verified the LinkedIn response head, PNG headers and dimensions, sitemap, and private metadata, including a published fixture wedding. The homepage canonical uses the existing production domain even when QA runs on localhost.
- After an approved `dev` to `main` release, re-inspect the production homepage with LinkedIn Post Inspector to refresh its cached preview. Local crawler verification does not refresh LinkedIn's production cache.

### 2 December 2026 — Warm Editorial Productivity pilot

- Refined the public homepage hierarchy, preserved the product and RSVP previews, and removed illustrative proof figures. The dashboard and shell retain the wedding context, role, countdown, and navigation, with planning shortcuts and upcoming work before secondary totals. Guests and Invitations use a compact search toolbar and disclosed filters. The guest invitation pairs its editorial header with an accessible, login-free RSVP flow.
- Development loopback connections now use the same pinned MongoDB URI that is checked before automatic fixture index initialization is enabled. Local Atlas and deployed connections keep their configured URI. The README and readiness guidance both retain approval of the ownership-conflict support procedure as a prerequisite for enabling the affected membership flow.
- The pilot awaits visual approval. No production deployment, migration or policy change was made. Milestone 7 and 8 acceptance requirements stay in effect. Review captures remain under the ignored design directory.
- Local verification covered the production build, the pinned fixture regression, organizer ownership holds and the pilot journeys. Desktop, tablet and mobile browser captures include eight viewport widths. At 320px with text enlarged to 200%, the guest roster and invitation rows reflow within the viewport.

### 2 December 2026 — Sitewide editorial refinement and public discovery

- Extended the approved palette, editorial card treatment and workspace hierarchy through shared page headers, auth, onboarding, public information, website templates and editor, and both gallery experiences. Kept planning controls compact and retained each wedding theme’s typography, alignment and color roles.
- Added an indexable public dashboard demo using the existing fictional sample. Added descriptive metadata and sitemap entries for the three fictional theme previews and `WebSite` structured data for the homepage. Actual organizer workspaces, wedding websites, invitation links and galleries keep their existing search and access boundaries.
- Changes remain local for review. Search indexing is provider-controlled. A hosted crawl and Search Console inspection can follow an approved release.
- Verified 132 desktop, tablet and mobile renders across 44 scenarios, with no document-level overflow or page exceptions. The home, public demo and sample themes reflowed at 320px with 200% text and application scripts blocked. Production build, TypeScript, lint, formatting, 10 unit tests and 45 targeted Chromium regressions passed using isolated fixtures.

### 3 December 2026 — Editorial review fixes

- The guest invitation skip link moves focus without replacing the credential fragment. Guest list search uses applied filters, clearing resets the filter controls across invitation tabs, and dashboard link names include the visible View label.
- Fixture index permissions now belong to the opened MongoDB connection. A runtime change in target invalidates the cached connection and account store selection. The existing connection settings and migration policy stay in place, with no migration required.
- The sitewide changes and these fixes are pending visual review on `dev`. Comparison captures remain under the ignored design directory.

### 3 December 2026 — Workspace composition refinement

- Shared organizer layouts now use consistent panel, toolbar, statistic, button, dialog and spacing rules. Dense data and the website editor use the wider workspace, while overview, reports and focused tools constrain their content according to the task.
- The overview groups upcoming work in an agenda and links each summary measure to its module. Planning lists, calendar, organizer roster and reports use grouped surfaces and content-sized rows so sparse records do not create oversized individual cards. Existing workflows and access rules are unchanged.
- Local visual verification covered 44 routes and states in Chromium, with the key workspace layouts checked from 320 to 2560 CSS pixels. The browser regression covered public pages, onboarding, planning, collaboration, guest invitations and RSVP, website publishing, media and settings using isolated fixtures.
- The composition and homepage refinements received visual approval. The open homepage hero keeps its editorial typography, with extra vertical space on desktop. Captures and fixture scripts stay under the ignored design directory.
- The final review fixes restore keyboard submission of advanced guest filters and pin Playwright workers to the local mail fixture. Final local validation passed 37 targeted Chromium tests, 17 unit and isolated integration tests, the Turbopack production build, TypeScript, lint, formatting, and `git diff --check`.
- Milestone 7 remains open for terminal hosted cleanup evidence. Milestone 8 remains open for policy and ownership-conflict procedure approval, physical-device and assistive-technology checks, and final deployed verification. Google Places and RSVP confirmation emails remain deferred.

### 3 December 2026 — Hosted acceptance closure and final QA

- Milestone 7 closed after the 20:36 IST read-only Atlas and R2 verification. All eight disposable accounts and four weddings, scoped child records and corresponding lifecycle jobs were gone. All 24 fixture R2 prefixes were empty, and no fixture membership crossed wedding scope. Earlier scheduler logs and checkpoint changes establish automatic processing. This check did not invoke workers or mutate hosted data.
- The organizer browser test now follows the application's sign-out, account-switch and access-revocation navigations. The release's synchronized `dev` CI failures were `ERR_ABORTED` from competing test and session-guard navigations. The organizer and stalled-refresh tests now remove the test access cookie from an inert page before entering the protected route. These changes are limited to the tests and preserve their server-denial, session-refresh and browser-redirect assertions.
- All 13 organizer and authentication Chromium tests passed on isolated fixtures. Both previously intermittent cases also passed three runs each with two workers, using the existing timeouts and no retries. TypeScript, focused ESLint and formatting checks passed.
- Release PR #4 passed its required CI and deployed automatically. A focused hosted recheck passed production health, mobile-emulated keyboard navigation, and Axe scans for the homepage, sign-in and public demo. [Production readiness](PRODUCTION_READINESS.md#3-december-2026-hosted-acceptance-closure-and-final-qa) records the evidence and remaining Milestone 8 requirements.

### 3 December 2026 — Milestone 8 approval handoff

- PR #5 is live at `d2e4796`, with post-merge CI green on `main` and `dev`. A focused rehearsal passed the ownership-hold, operator reauthentication and guest-access checks on isolated fixtures. Hosted support, PWA assets and automated accessibility checks passed in Android Chromium and iPhone WebKit emulation.
- The owner is the responsible operator. Milestone 8 awaits policy and procedure approval, mailbox confirmation, physical-device and screen-reader evidence, and provider review. The current local Atlas credential has a broader role than the application requires. The existing credential decision remains in effect, and this risk is recorded for owner sign-off. [Milestone 8 handoff](PRODUCTION_READINESS.md#3-december-2026-milestone-8-approval-handoff)

### 3 December 2026 — Milestone 8 complete

- The owner approved the final Privacy, Terms and Help & Support wording and the ownership-conflict procedure. Completed wedding data stays until authorized deletion. Expiry ends access without queuing deletion. The owner remains the responsible operator. Credentials and infrastructure remain as configured.
- The build, four targeted Chromium tests, six automated policy accessibility scans and the isolated retention check passed. The public support link matches the configured address and the domain has an MX record. The owner accepted the documented limitations. Inbox receipt and monitoring, physical-device and screen-reader checks, and private provider-dashboard evidence remain unverified. [Completion evidence](PRODUCTION_READINESS.md#3-december-2026-milestone-8-final-review)

### 4 December 2026 — Google Places activation follow-up

- Discover Vendors uses the existing guarded server integration, routes Photography to Text Search, displays official attribution and opens vendor coordinates and the Place ID in Google Maps. Saving uses organizer-entered vendor data and the Place ID. The search note explains that some results can fall outside the selected radius.
- The Turbopack build and six targeted unit tests passed. The Photography regression checks that a saved city cannot override the venue coordinate bias. The mocked Chromium smoke covered authorization, filters, loading and empty states, provider errors, quota enforcement and persistence. After the key was configured locally, real Text Search and Nearby Search both returned results. The local Chromium smoke with real Google responses verified city-based Photography, event-radius Florists, the coordinate link and vendor save and readback in an isolated database.
- Hosted activation and verification are pending an approved deployment with the Production environment variable. [Configuration and usage limits](../README.md#google-places-vendor-discovery)

### 5 December 2026 — Public wedding imagery

- Added five generated Indian wedding editorial photographs to the homepage theme cards, sample invitation and gallery, and the three fictional wedding website previews. These decorative images are local WebP assets with responsive Next.js Image sizing and reserved space. Marketing images use lazy loading.
- Kept the borderless homepage hero, dashboard demo, existing preview actions, and customer-authored sites, invitations and galleries as approved. The photography is confined to fictional examples.
- The local production build, TypeScript, lint, 14 unit tests and 24 public Chromium regressions passed. Browser checks verified image loading, sample RSVP, dialog focus and responsive layout from 320 to 2560 CSS pixels. The owner approved the desktop and mobile comparisons, which remain in the ignored design directory.
