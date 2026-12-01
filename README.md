# Make My Marriage

A wedding planning and collaboration workspace for couples and their families.

The public homepage and process liveness endpoint at `GET /api/health` run without credentials or external services. Organizer accounts use MongoDB.

## Branches and releases

Work on `dev` and push development changes to `origin/dev`. GitHub runs `validate` on pushes and pull requests targeting `dev` or `main`. For production, open a pull request from this repository’s `dev` to `main`. Keep the branch up to date and merge only after `validate` succeeds, conversations are resolved, and the production release is explicitly approved. GitHub requires zero reviewer approvals during solo development. Use a merge commit to preserve the shared branch history, then merge `origin/main` back into `dev` before continuing development.

In Vercel, the production environment must track `main`. The repository’s `vercel.json` allows automatic Git deployments from `main` only and leaves the existing job schedule in place. The updated repository configuration reaches `main` through the first approved release PR. For the project settings and remaining hosted checks, see [Production readiness](docs/PRODUCTION_READINESS.md).

## Local development

Use Node.js 24.22.3 and npm 11.18.0. The Node.js release includes the November 2026 security fixes. CI reads the same version from `.node-version`. On Windows PowerShell, `npm.cmd` and `npx.cmd` can be used if script execution is restricted.

```sh
npm ci --strict-peer-deps
npm run dev
```

Open [localhost:3000](http://localhost:3000). `.env.example` documents environment values as features introduce them. Store local credentials in the ignored `.env.local`.

For signup and sign-in, configure `MONGODB_URI` with a local MongoDB replica set or a separate Atlas development database. A replica set is required because signup creates the account and its initial session in one transaction. Set `APP_ORIGIN` to the exact origin you open in the browser, with no trailing slash. Generate separate random values for the two auth secrets using the command in `.env.example`.

Before enabling account or wedding access in a deployment, set `MONGODB_URI` in the migration command’s environment to target that deployment’s database, then run `npm run db:migrate`. The command applies unapplied entries from the ordered migration registry and records each successful migration in `schema_migrations`. Production startup requires the account and wedding migrations. Development initializes its indexes automatically. Use a migration credential with index-creation permissions if the runtime account has narrower access.

Configure the recovery values in `.env.example` to enable password reset email. Use a verified Resend sender with click tracking disabled, a separate encryption key for queued reset links, and a daily sending limit within the domain’s provider allowance. The app reserves quota per delivery per UTC day and reuses that reservation for retries in the same window. Subscribe `/api/v1/webhooks/resend` to delivered, bounced, complained, failed, and suppressed email events. The app attempts the first delivery after returning the confirmation response.

`vercel.json` declares a 15-minute Vercel Schedule for `GET /api/internal/jobs/process`. Set `CRON_SECRET` in the deployment environment so Vercel can send the required bearer token. Hobby jitter means a scheduled retry may miss the 15-minute password-reset link lifetime. See the [production-readiness notes](docs/PRODUCTION_READINESS.md#milestone-7-hosted-acceptance) for hosted verification and plan limits.

Organizer invitations use migration `003-organizer-collaboration`, a verified `ORGANIZER_EMAIL_FROM` sender with click tracking disabled, and their own 32-byte base64url `ORGANIZER_EMAIL_KEY`. Set `ORGANIZER_EMAIL_DAILY_LIMIT` so that organizer and recovery limits combined fit the Resend account allowance. The same job processor and webhook handle both flows. Resending rotates the invitation credential. The email delivery outcome remains separate from membership acceptance. Retain the encryption key while queued invitations drain. An ambiguous send is retained for operational reconciliation after bounded retries. Review the ownership-conflict support procedure described in the approved clarifications before exposing these flows publicly.

Wedding planning routes use migration `004-wedding-planning` for events, tasks, vendors, and expenses. The calendar and dashboard read those records directly. Both organizer roles can update planning records. Checklist items are deduplicated by wedding, template, item, and event. Expense amounts use integer paise. Expense receipt links accept only validated private receipt assets owned by the wedding. Upload and download depend on the shared private media milestone.

Guest workflows use migration `005-guest-invitations`. Set a distinct 32-byte `GUEST_INVITATION_KEY` to enable personalized links. Configure `GUEST_EMAIL_FROM`, `GUEST_EMAIL_KEY`, and `GUEST_EMAIL_DAILY_LIMIT` for campaigns with a verified sender and click tracking disabled. Campaigns use the existing signed Resend webhook and authorized recurring job endpoint. Bulk sending requires platform approval. Set `GUEST_E2E=1` and use disposable keys and the local email fixture for the guest suite. Supply the organizer email fixture settings for the test that invites a Manager. Production readiness still requires a live Resend test and hosted job verification.

Website and livestream workflows use migration `006-wedding-website`. YouTube embeds require no API key. A wedding website can be published without a cover. The editor uploads covers through the shared media flow and attaches the processed asset with the current website revision. Public, organizer, and invitation cover reads each apply their existing access checks.

Private media uses migration `007-private-media`. Set `R2_ACCOUNT_ID`, `R2_BUCKET`, `R2_ACCESS_KEY_ID`, and `R2_SECRET_ACCESS_KEY` in the server environment for a private bucket and a bucket-scoped Object Read & Write key. Disable public bucket access. Allow the exact application origins in R2 CORS for `PUT`, `GET`, and `HEAD` with the `Content-Type` request header. Configure a lifecycle rule to expire the `staging/` prefix after a day as a backup for routine cleanup. Keep these credentials out of source control. Give `GALLERY_LINK_KEY` its own random 32-byte base64url value and retain it while existing links are in use.

The browser uploads directly with a five-minute signed PUT. The app validates actual size and image bytes, strips metadata, writes immutable WebP derivatives, and publishes successful gallery photos automatically. JPEG, PNG and WebP are supported. Gallery photos cap at 15 MiB, receipts at 8 MiB, and website covers at 3 MiB. Guests have a shared gallery credential and can only read approved albums or upload where both gallery and album policy permit it. Downloads use three-minute signed links. Rotation, revocation, and deletion stop new grants. Previously issued storage URLs can be used until they expire or the stored object is removed.

Run the existing protected `/api/internal/jobs/process` trigger regularly with `CRON_SECRET` to resume interrupted jobs and remove expired uploads, retired covers, deleted albums, and unattached assets. Verify this trigger, real R2 browser CORS and signing, staging expiration, independent media backups, and redaction of gallery credential paths before a hosted release.

Use `WEBSITE_E2E=1` for website regressions or `MEDIA_E2E=1` for shared media regressions. Use a fresh test database and disposable keys, including `GUEST_INVITATION_KEY` for website tests and `GALLERY_LINK_KEY` and `CRON_SECRET` for media tests. Playwright starts a loopback S3 fixture. Its checks exercise local signing and application behavior. A hosted R2 bucket is needed for live integration verification.

### Settings, support and operations

Apply migration `008-settings-operations` before using lifecycle jobs. Use the protected recurring job endpoint to finish account and wedding deletion. The application immediately restricts access before cleanup begins. Confirm hosted job scheduling, recovery and retention policy before enabling real weddings.

Set a server-only `GOOGLE_PLACES_API_KEY` restricted to Places API (New) to enable discovery. Manual vendor management works without it. `SUPPORT_EMAIL` optionally enables an email link on the support page. Abuse reports go to the operator queue.

Platform operator accounts are provisioned out of band. Operators use `/platform` to start a separate short-lived session by confirming their password. Ordinary wedding Admins cannot enter the operator console.

## Validation

```sh
npm run lint
npm run typecheck
npm run format:check
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

Playwright serves the production build on port 3100. Run `npm run format` to apply Prettier formatting. GitHub Actions is configured to run the browser, account, recovery, and organizer collaboration suites on Linux with a disposable replica set and a local email fixture.

For the lifecycle integration tests, point `LIFECYCLE_TEST_MONGODB_URI` at a disposable loopback replica set started with `--setParameter enableTestCommands=1`, then run `npm test -- tests/integration/lifecycle-cleanup.test.ts`. The suite creates its own database and uses a failpoint to verify the worker deadline. CI runs this suite against its isolated MongoDB instance.

If the default build fails on Windows because Turbopack cannot create an external-package junction, run `npm run build -- --webpack` and then run Playwright against that build. CI continues to check the default build on Linux.

To include the organizer account, wedding, and planning browser tests, run the suite with `AUTH_E2E=1`, `APP_ORIGIN=http://127.0.0.1:3100`, and `MONGODB_URI` pointing at a disposable test database on a replica set. The tests create accounts, sessions, weddings, and scoped planning and dashboard records.

Set `AUTH_RECOVERY_E2E=1` to include password recovery. Use the same isolated MongoDB setup and supply test values for `RECOVERY_EMAIL_FROM`, `RECOVERY_EMAIL_KEY`, `RECOVERY_EMAIL_DAILY_LIMIT`, `CRON_SECRET`, and `RESEND_WEBHOOK_SECRET` in the test process. The webhook secret must use the `whsec_` prefix followed by a base64 test key. Playwright uses a local email server and a test API key.

Set `ORGANIZER_E2E=1` to include collaboration tests with the same replica set, test cron and webhook secret, and local email server. Supply test values for `ORGANIZER_EMAIL_FROM`, `ORGANIZER_EMAIL_KEY`, and `ORGANIZER_EMAIL_DAILY_LIMIT`. These tests exercise the email API contract through the fixture. A real inbox check uses the verified sender, live Resend credentials, signed webhook, and hosted recurring processor.

ESLint 9 is end-of-life and is retained temporarily for the current Next.js preset. Several plugins in that preset still declare peer support only through ESLint 9. Revisit the upgrade when a supported configuration can pass strict peer resolution and preserve the existing lint coverage.

## Design

- [Product requirements](docs/PRD.md)
- [System design](docs/SYSTEM_DESIGN.md)
- [Database design](docs/DATABASE_DESIGN.md)
- [API specification](docs/API_SPECIFICATION.md)
- [Approved clarifications](docs/APPROVED_CLARIFICATIONS.md)
- [Implementation roadmap](docs/IMPLEMENTATION_ROADMAP.md)

Geist and Fraunces are served locally under the SIL Open Font License. The asset sources and licenses are included in [the fonts directory](src/app/fonts).
