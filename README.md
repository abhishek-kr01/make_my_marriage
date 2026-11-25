# Make My Marriage

A wedding planning and collaboration workspace for couples and their families.

Phase 0 provides a minimal branded home and a process liveness endpoint at `GET /api/health`. The scaffold runs without credentials or external services.

## Local development

Use Node.js 24.22.3 and npm 11.18.0. The Node.js release includes the November 2026 security fixes. CI reads the same version from `.node-version`. On Windows PowerShell, `npm.cmd` and `npx.cmd` can be used if script execution is restricted.

```sh
npm ci --strict-peer-deps
npm run dev
```

Open [localhost:3000](http://localhost:3000). `.env.example` documents environment values as features introduce them. Store local credentials in the ignored `.env.local`.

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

Playwright starts the production build on port 3100. Run `npm run format` to apply Prettier formatting. GitHub Actions runs the same checks with Chromium on Linux.

ESLint 9 is end-of-life and is retained temporarily for the current Next.js preset. Several plugins in that preset still declare peer support only through ESLint 9. Revisit the upgrade when a supported configuration can pass strict peer resolution and preserve the existing lint coverage.

## Design

- [Product requirements](docs/PRD.md)
- [System design](docs/SYSTEM_DESIGN.md)
- [Database design](docs/DATABASE_DESIGN.md)
- [API specification](docs/API_SPECIFICATION.md)
- [Approved clarifications](docs/APPROVED_CLARIFICATIONS.md)

Geist and Fraunces are served locally under the SIL Open Font License. The asset sources and licenses are included in [the fonts directory](src/app/fonts).
