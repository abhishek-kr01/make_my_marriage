# Project status

The Phase 0 scaffold and the public homepage are implemented. Milestone 1 still needs the account and wedding workspace flows described in the [implementation sequence](SYSTEM_DESIGN.md#16-implementation-sequence).

## Delivered

### 26 November 2026 — Phase 0 scaffold

- Set up the npm-managed Next.js App Router application with TypeScript, Tailwind CSS, local fonts, and a light brand palette.
- Added a branded home, error and 404 pages, and the `/api/health` process liveness endpoint. The scaffold runs without external services or credentials.
- Set up GitHub Actions validation and the initial Vitest and Playwright coverage.
- Commit `728a751`.

### 26 November 2026 — Public homepage

- Built the responsive homepage from the desktop and mobile Stitch designs using the approved V1 scope.
- Added the sample wedding workspace, planning feature previews, Royal Traditional, Modern Minimal and Floral Romance theme previews, a sample RSVP, a private gallery mockup, and FAQs.
- The homepage uses illustrative figures and links to the sample workspace. Signup, login, support contact, and legal pages are pending.
- Commit `e349806`.

## Next milestone

Milestone 1 covers MongoDB setup, accounts and sessions, account recovery, wedding creation and onboarding, organizer invitations, role-based access, and the dashboard foundation. The exit criterion is that two authenticated organizers can securely share one wedding workspace.
