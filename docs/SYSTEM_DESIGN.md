# Make My Marriage
## System Design & Architecture Document (SDAD)

**Version 1.0 | 25 November 2026**  
**Status:** Approved architecture baseline; implementation design pending  
**Product baseline:** PRD v1.0, amended by the final architecture decisions  
**Scope:** V1 deployed application
**Tagline:** Plan Together. Celebrate Together.

## 1. Executive summary

Make My Marriage is a wedding-centric, collaborative web application for Indian couples and their families. It combines wedding planning, events, tasks, actual expense tracking, vendors, invitations, RSVP, customizable wedding websites, private photo sharing and YouTube livestreams. Guests do not create accounts. The system is designed as one TypeScript modular monolith, with Next.js App Router for UI and Node.js Route Handlers for explicit REST APIs. MongoDB Atlas is the authoritative application database, Cloudflare R2 stores files, Resend delivers emails, Google Places supplies vendor discovery, and Vercel hosts the application.

The initial implementation prioritizes a solo developer's delivery speed, secure tenant isolation, low operating cost and predictable behavior. Modules share a deployment and database but have explicit responsibilities and service interfaces. No separate Express/NestJS backend, Redis, dedicated workers, WebSockets, analytics platform or external monitoring service is required in V1.

This document specifies high-level architecture, security boundaries, core flows, persistence strategy, operational constraints and implementation milestones. It intentionally does not freeze physical Mongoose schemas, complete OpenAPI contracts, pixel-level UI specifications or package versions. Those are follow-on deliverables.

## 2. Architecture decisions and scope

| Area | V1 decision |
|---|---|
| Architecture and repository | Modular monolith; one Next.js project, one GitHub repository, npm |
| Frontend and runtime | Next.js App Router, React, TypeScript; supported Node.js LTS |
| Backend | Next.js Route Handlers, explicit REST API under `/api/v1` |
| UI and state | Tailwind CSS, shadcn/ui, TanStack Query, React state/Context |
| Data and validation | MongoDB Atlas, Mongoose, Zod |
| Authentication | Custom email/password; JWT access and rotating refresh tokens backed by MongoDB sessions |
| Authorization | Admin and Manager; separate internal platform operator permissions |
| Guest access | No accounts; individual invitation tokens and one shared gallery token per wedding |
| Files | Cloudflare R2, AWS SDK v3, presigned URLs, Sharp |
| Email and jobs | Resend, React Email, persistent MongoDB batches, Next.js `after()`, Vercel Cron |
| Vendor discovery | Google Places API (New), results list; Google Maps external directions |
| Livestream | YouTube embed; no native video broadcasting |
| Deployment | Vercel; free-first where eligible, paid capacity when needed |
| Observability | Basic structured application/server logs, built-in provider metrics |
| Testing | Vitest, React Testing Library, integration tests, Playwright |
| Exclusions | No Redis, Docker initially, monorepo, microservices, realtime, external monitoring or MVP analytics |

### 2.1 Product rules carried forward

One active wedding membership per account; multiple organizers per wedding; at least one Admin; both partners can be Admins. Admins manage membership, wedding completion, and destructive workspace operations, while Managers share ordinary planning access. All expenses are visible to organizers; there is no budgeting, payment schedule, vendor payment processing, travel or accommodation module. One guest record represents an invitation group, with one RSVP and accompanying guest count applying to all invited events. Three configurable website themes, public or invitation-only visibility, manual WhatsApp link sharing, email invitations and manual RSVP reminders remain in scope. Completed weddings remain accessible subject to retention and quotas. No guest accounts, professional planner multi-wedding dashboard, AI, marketplace, native apps or full offline synchronization.

### 2.2 Explicit amendments to PRD v1.0

| Original requirement | Superseding V1 decision |
|---|---|
| Email verification required before access | No mandatory signup or membership verification step; secure emailed organizer invitations still required |
| Guest uploads require approval | Automatically publish only after technical validation; organizer deletion and upload disable controls |
| Multiple gallery access links | One shared wedding gallery link and QR, revocable and regenerable |
| Product analytics | Not included in MVP |
| External monitoring | Basic application logs and built-in provider metrics only |
| Guest/photograph planning capacity | Design for 1,000 invitation records and 5,000 photographs per wedding; quotas may be lower |
| Location and background execution | Structured address and coordinates; persistent bounded email batches |

These amendments override contradictory PRD acceptance criteria, onboarding flows and release checklist entries. All non-conflicting product requirements remain in force.

## 3. System context and quality attributes

### 3.1 Actors and boundaries

- Organizer (Admin or Manager): authenticated browser/PWA user with access to exactly one active wedding.
- Guest: anonymous browser user presenting a valid invitation or gallery credential; public website visitors may see only explicitly published content.
- Platform operator: separate privileged internal identity for suspensions, quota controls and abuse handling; not a third wedding role.
- External providers: MongoDB Atlas, Cloudflare R2, Resend, Google Places and YouTube. They are managed dependencies, not independently owned application services.

```mermaid
flowchart TD
  O[Organizers] -->|HTTPS| V
  G[Guests / public visitors] -->|HTTPS| V
  P[Platform operator] -->|HTTPS| V
  subgraph V[Vercel: one Next.js deployment]
    UI[App Router UI / SSR]
    API[Node.js REST Route Handlers]
    S[Domain services + authorization]
    J[Bounded job processor]
    UI --> API
    UI -->|Server-side reads| S
    API --> S
    J --> S
  end
  C[Vercel Cron] --> J
  S --> DB[(MongoDB Atlas)]
  S --> R[(Private Cloudflare R2)]
  J --> E[Resend]
  E -->|Signed webhooks| API
  S --> M[Google Places]
  G -->|Signed upload / download| R
  O -->|Signed upload / download| R
  G -->|Embedded player| Y[YouTube]
```

Figure 1. Logical system context and runtime boundaries. The API and processor belong to the same deployable application; direct media transfers bypass its HTTP request bodies.

### 3.2 Quality targets

| Quality | Initial target / approach |
|---|---|
| Security | Zero known cross-wedding exposure; authorization on every protected operation |
| Correctness | Consistent RSVP counts, monetary totals and membership invariants under retries/concurrency |
| Availability | PRD operating target of 99.5% monthly; not a provider SLA or measured result |
| Performance | PRD web targets: LCP ≤2.5 s, INP ≤200 ms, CLS ≤0.1 at p75 under representative conditions |
| API latency | Aim for p95 under 1 s for routine operations, excluding third-party delays and file transfers; validate by testing |
| Accessibility | WCAG 2.2 AA target; mobile-first interfaces and clear error states |
| Maintainability | Thin HTTP handlers; feature modules, shared validation and integration adapters |
| Recovery | Durable jobs, explicit error recovery and documented data recovery limitations |

## 4. Application structure and module boundaries

### 4.1 Layering

```mermaid
flowchart TD
  R[Route Handler / Server Component] --> A[Authentication + authorization + validation]
  A --> S[Domain service]
  S --> Q[Repository / data access]
  Q --> M[Mongoose models]
  M --> D[(MongoDB Atlas)]
  S --> I[Provider adapters]
  I --> X[Resend / R2 / Places]
```

Figure 2. Request and dependency flow. A Server Component may call an authorized service without a redundant internal HTTP request. Authorization and validation are not bypassed by direct service calls. [1]

The HTTP layer parses requests, obtains an authenticated or guest access context, invokes services and maps typed errors to responses. Services own workflows and business invariants. Repositories centralize tenant-scoped queries where useful; simple modules may use narrowly scoped model helpers instead of creating empty abstraction layers. Models enforce storage structure and indexes. Integration adapters isolate provider-specific calls. Server-only code must never be imported by Client Components. Avoid cyclic dependencies: modules communicate through service interfaces, not by modifying another module's persistence indiscriminately.

### 4.2 Domain responsibility matrix

| Domain | Ownership and key interactions |
|---|---|
| Auth / Users | Credentials, session rotation, profile, password recovery; supplies identity to authorization |
| Weddings / Organizers | Wedding settings, membership, invitations to join, last-Admin invariant, tenant context |
| Dashboard / Calendar | Read-only aggregation of events, tasks, expenses, vendors and RSVP; no duplicated calendar records |
| Events | Custom ceremonies, venues, visibility, schedules and dependency-aware cancellation/deletion |
| Tasks | Assignment, priorities, deadlines, status and reusable checklist templates |
| Expenses | Actual spend, categories, receipts and reports; agreed vendor cost is not spend |
| Vendors | Organizer-owned vendor records, event links and external discovery adapter |
| Guests / Invitations / RSVP | CSV import, guest groups, invited event sets, token lifecycle, attendance and email requests |
| Websites / Livestreams | Theme/configuration, publish state, visibility, stable slug, allowlisted YouTube references |
| Media | Albums, temporary uploads, validation, thumbnails, private retrieval, quotas and cleanup |
| Emails / Jobs | Delivery records, immutable batches, claim/retry/recovery, webhook reconciliation |
| Reports / Settings | Tenant-scoped exports, settings delegation, retention and deletion coordination |
| Platform administration | Restricted suspension, usage controls, abuse and support operations |

Marketing pages and static theme previews are presentation-only. Reusable checklist templates, built-in categories and themes may start as application constants. The 21 PRD modules map into the domain boundaries above; they do not require 21 deployable components.

### 4.3 Proposed repository layout

```text
make-my-marriage/
├── docs/                       # PRD, SDAD, database and API docs
├── public/                     # Static public assets, PWA icons
├── src/
│   ├── app/                    # App Router pages and REST route handlers
│   │   ├── (marketing)/
│   │   ├── (auth)/
│   │   ├── (dashboard)/dashboard/
│   │   ├── (guest)/w/[slug]/
│   │   ├── (guest)/invite/[token]/
│   │   ├── (guest)/gallery/[token]/
│   │   └── api/{v1,internal}/
│   ├── components/             # Shared UI primitives
│   ├── features/               # Feature-specific UI, queries, forms
│   ├── hooks/ and providers/   # Shared client behavior
│   ├── server/
│   │   ├── modules/            # Services, repositories, models
│   │   ├── auth/               # Token, session and authorization helpers
│   │   ├── database/           # Cached connection and index scripts
│   │   ├── integrations/       # R2, Resend, Places adapters
│   │   └── jobs/               # Bounded processing and recovery
│   ├── shared/                 # Safe shared DTOs, Zod schemas, constants
│   └── config/                 # Validated configuration
├── tests/                      # Unit, integration, E2E
├── .env.example
├── next.config.ts
├── vercel.json
├── package.json / package-lock.json
└── README.md
```

The tree is illustrative. Route groups do not contribute URL segments. Use a consistent naming convention and avoid speculative abstractions. Install supporting libraries when their features are implemented: React Hook Form, Lucide React, Recharts, date-fns, Sonner, dnd-kit and qrcode.

## 5. Persistence and multi-tenancy

### 5.1 Shared-collection model

Wedding is the tenant boundary. All tenant-owned documents carry `weddingId` (or are the Wedding root itself). Global identities, sessions and global configuration are not tenant-owned. A membership is a separate relationship so future multi-wedding support need not restructure the User entity. One active membership is enforced in V1 with a unique partial index on userId for active memberships, in addition to service checks. Every tenant-owned lookup, update, deletion and aggregation must include the authorized wedding identifier. Related object IDs are also validated within that wedding; trusting a client-provided weddingId or foreign ID is forbidden.

```mermaid
erDiagram
  USER ||--o{ MEMBERSHIP : has_history
  WEDDING ||--o{ MEMBERSHIP : includes
  WEDDING ||--o{ EVENT : contains
  WEDDING ||--o{ TASK : contains
  WEDDING ||--o{ EXPENSE : records
  WEDDING ||--o{ VENDOR : manages
  WEDDING ||--o{ GUEST : invites
  GUEST ||--o| INVITATION : current
  WEDDING ||--o| WEBSITE : publishes
  WEDDING ||--o{ ALBUM : owns
  ALBUM ||--o{ PHOTO : contains
  WEDDING ||--o| GALLERY_ACCESS : current
  EVENT ||--o| LIVESTREAM : embeds
```

Figure 3. Conceptual relationships, not a physical ER schema. Membership history may include multiple inactive records, but only one may be active per user. RSVP is embedded in Guest; events may reference vendors and guests may reference several invited events.

### 5.2 Collection inventory (proposed)

| Collections | Data ownership and modeling |
|---|---|
| users, sessions, password_reset_tokens | Global identity and session lifecycle; credential digests, expiry and revocation |
| weddings, wedding_memberships, organizer_invitations | Tenant root, member role/status and single-use joining credentials |
| events, tasks, expenses, vendors | Separate independently growing records; optional event/vendor links |
| guests, guest_invitations | Guest profile, allowed companions, invited event IDs and embedded current RSVP; separate invitation credential lifecycle |
| wedding_websites, livestreams | One current website configuration per wedding; event-specific YouTube settings |
| albums, photos, gallery_access_links | Media metadata and one current shared gallery credential per wedding |
| email_deliveries, jobs | Durable batch state and per-recipient outcomes, scoped to wedding where relevant |
| usage / rate-limit records | Atomic quota reservations and expiring counters; can share suitable operational collection structure |

Use selective embedding for bounded settings, coordinates, RSVP and theme configuration; use references for growing lists. Store only object keys and metadata for images/receipts, never binary media in normal documents. Preserve financial records on vendor/event deletion by unlinking or retaining a historical label. Use integer paise with safe-integer validation and bounded amounts, INR initially; never sum floating-point rupee amounts.

### 5.3 Index and consistency strategy

Proposed indexes include normalized unique email, unique published website slug, membership partial uniqueness, unique active invitation per guest, unique token digest, tenant-prefixed indexes for list filters and sort order, job eligibility/lease queries, and TTL indexes for expiring sessions and temporary records. TTL deletion is asynchronous: every access check must independently enforce expiry. Use compound indexes according to actual query plans, not an index for every field. Use explicit deployment scripts for index changes and data migrations. Connection initialization is cached per warm runtime instance; pool sizes and serverless concurrency must be tuned to Atlas limits. Keep production and preview databases isolated.

Atomic single-document operations are preferred. Use transactions for coupled records such as creating a wedding plus its first membership, consuming a joining invitation plus adding membership, and durable batch issuance where needed. Guard last-Admin removal by making competing role changes update a shared wedding version/guard record in the transaction, not just reading a count. Retry transient conflicts safely. Quota reservations must use conditional increments; reconcile abandoned reservations. RSVP replacement uses a single atomic update and derived totals, not increment-only counters. Concurrent ordinary edits may use version checks or explicit last-write-wins where harmless. Validate all related IDs and handle deletion dependencies deliberately.

## 6. Authentication, authorization and guest credentials

### 6.1 Organizer identity and sessions

Custom session-based authentication in this document means **JWT access and rotating JWT refresh tokens backed by persistent MongoDB session records**, preserving the previously agreed custom JWT decision. It is not a purely stateless JWT implementation or third-party auth framework. Use jose for JWT cryptography and Argon2id for password hashing, with parameters benchmarked against deployment limits and OWASP guidance [9]. Do not implement cryptographic primitives manually.

| Control | V1 default / rule |
|---|---|
| Signup | Name, normalized email, password; no verification screen or OTP |
| Access token | 15 minutes; minimal claims including subject, session ID, expiry and token type |
| Refresh token | 7-day absolute session lifetime initially; rotate on use, store digest and generation in MongoDB |
| Cookie policy | HttpOnly, Secure in production, SameSite=Lax or stricter as compatible, host-only, appropriate path; no localStorage |
| Token verification | Allowlisted algorithm, issuer, audience, expiry and token type; separate token purposes and secrets |
| Logout / suspension | Revoke session or account access; check active session and account status on protected requests |
| Password reset | Single-use random emailed token, digest stored, 15-minute proposed expiry; revoke sessions on completion |
| Refresh concurrency | Single-flight refresh in client; atomic compare-and-swap rotation; stale/reused tokens fail safely; revoke compromised family and reauthenticate |
| Joining invitation | Single-use random token, matching intended email, expiry (7 days proposed), explicit acceptance |

Password policy should allow passphrases, reject common compromised passwords where practical, and impose bounded lengths to limit hashing abuse. Rate-limit signup, login, recovery and token endpoints with shared MongoDB counters. Return generic login and recovery responses. Password reset and account email changes require proof of mailbox control; changing email should remain deferred unless a secure flow is implemented.

### 6.2 Unverified email risk and account claiming

No mandatory email verification is an approved UX decision, not evidence of mailbox ownership. An attacker can pre-register someone else's address. Require possession of the emailed organizer invitation before creating membership. For an existing unverified account, do not attach a wedding to the old credential/session merely because the email matches. Require mailbox-based account claim (via the invitation or password recovery), set fresh credentials and revoke all previous sessions atomically before joining. When recovery or secure claiming conflicts with an existing membership, keep the membership and revoke previous sessions, place workspace access on hold, and require authorized support resolution before granting access. Preserve the active membership slot and keep private wedding details out of conflict responses. Invite tokens consumed through mailbox proof may record that proof internally without adding a standalone verification screen. For new accounts created through an invitation, bind signup to its intended email and consume the token only during successful membership acceptance. Link scanners must not consume invitations on GET. Restrict high-volume sending for unverified public accounts using quotas and controlled enablement; otherwise the product becomes a spam relay. This is a recommended safety implementation of the approved no-verification rule, not a new signup step.

#### Ownership-conflict resolution for release review

1. Keep the hold active and give the requester a case reference. Verify mailbox control through the recovered account and verify prior workspace authorization separately through an independently established channel. Keep workspace details out of the case response. Never request a password, active invitation URL, or reset token.
2. An authorized operator records the account and membership IDs, the evidence, and the approved decision in a restricted case record. If workspace authorization is established, restore only that membership. If the request is to end it, verify the workspace's authorization and preserve another usable Admin first. Escalate contested or sole-Admin cases and keep access held while unresolved.
3. Apply the approved decision through a restricted, audited operation that rechecks the hold, account state, and membership version in a transaction. Preserve membership history. If ending the membership, unassign unfinished tasks. Advance the membership version and revoke previous sessions so the organizer signs in with fresh credentials. Any new wedding then requires a separate fresh invitation.

Milestone 1B implements the hold. Public enablement requires approval of this procedure, a private support channel, and verification of the operator workflow.

### 6.3 Access decision matrix

| Access path | Required context |
|---|---|
| Organizer APIs / SSR | Valid JWT, active session/account, current active membership, wedding not suspended |
| Membership changes / workspace deletion | Above plus Admin role; last-Admin guard and reauthentication for deletion |
| Personalized invitation / RSVP | Valid non-revoked invitation token, correct guest and wedding, RSVP deadline and allowance |
| Shared gallery | Valid current gallery token, wedding/gallery active; upload permission and quota for writes |
| Public website | Published + public visibility; only explicitly published fields/events |
| Invitation-only website | Valid scoped invitation context; filter restricted events to invitee |
| Internal job endpoint | Server secret, constant-time comparison; bounded processing only |
| Platform administration | Separate internal permission; least privilege and protected operational records |

### 6.4 Login-free guest tokens

Generate high-entropy random credentials (e.g., 32 random bytes, URL-safe encoding). Use separate token scopes for invitations, galleries, joining and recovery. Persist token digests for lookup; if raw shareable links must be recoverable, encrypt the token with a separately managed server key, never plaintext in logs or analytics. Regeneration invalidates old credentials; guest invitation rotation preserves the current RSVP. A shared gallery link is a bearer credential: a forwarded QR grants access to anyone possessing it. Short-lived signed media URLs may remain valid until expiration, even after link revocation. On private pages send no-store and restrictive Referrer-Policy headers, avoid third-party content that receives private URLs, and redact access tokens in app/provider logs where possible. Consider exchanging incoming link tokens for a scoped cookie and redirecting to a clean URL where practical; guest access remains login-free. Do not place tokens in public caches, sitemaps or pre-rendered pages.

## 7. REST API and frontend rendering

All client mutations use explicit REST endpoints. Server-rendered reads may invoke the same domain services directly, enforcing the same access context [1]. Use typed DTOs, Zod parsing at boundaries, whitelisted query/filter fields, pagination limits and centralized error mapping. Return JSON (except CSV, redirects and other documented formats). Use `201` for creation, `202` for accepted asynchronous jobs, `400`/`422` for invalid input, `401` for missing/invalid authentication, `403` for disallowed actions, `404` for inaccessible tenant resources, `409` for conflicts, `429` for rate limits, `5xx` for internal/provider failures. Avoid returning raw Mongoose documents, database errors or secrets. Use request IDs and stable machine-readable error codes; a response contract example is `{ "error": { "code": "VALIDATION_ERROR", "message": "Invalid input", "requestId": "..." } }`.

| Route group (illustrative) | Responsibilities |
|---|---|
| `/api/v1/auth/*`, `/users/me` | Signup/login/refresh/logout, recovery and profile |
| `/api/v1/weddings`, `/organizers`, `/dashboard` | Tenant creation/settings, membership, aggregate reads |
| `/api/v1/events`, `/tasks`, `/expenses`, `/vendors` | Planning CRUD, filters, vendor discovery |
| `/api/v1/guests`, `/invitations`, `/email-campaigns` | Import, guest records, tokens, issue/resend, bulk progress |
| `/api/v1/websites`, `/albums`, `/photos`, `/livestreams` | Publishing, uploads, gallery settings and livestream |
| `/api/v1/public/invitations/:token/rsvp` | Guest attendance submission with scoped credential |
| `/api/v1/public/galleries/:token/*` | Authorized gallery listing and upload initiation/finalization |
| `/api/v1/reports/*`, `/platform/*` | Exports and internal operations with separate permission |
| `/api/internal/jobs/process`, `/api/v1/webhooks/resend` | Protected scheduler and signature-verified provider events |
| `/api/health` | Minimal liveness response, no secrets |

Paths after `/api/v1` are abbreviated where grouped. Detailed request/response models, pagination and OpenAPI schemas belong in the API specification. Use cursor pagination for galleries and other growing lists; stable sort plus ID tie-breaker. Offset pagination is acceptable for bounded lists. All unsafe cookie-authenticated requests need same-origin/CSRF protections. Guest token writes require scoped authorization, rate limiting and validation. CSV import/export must validate rows, report duplicates and protect against spreadsheet formula injection. Cap upload/import sizes; avoid loading unbounded records into memory.

Marketing and theme previews may use static rendering/CDN. Organizer pages and all private guest pages render dynamically with no shared caching. Public wedding websites initially render dynamically; introduce safe public caching only after publish/unpublish invalidation is tested. TanStack Query handles client server-state, mutation invalidation and limited campaign/upload polling; clear cached private data on logout or membership change. Use React Hook Form + Zod for forms and ordinary React state for UI. PWA installation and safe static asset caching only; never cache private guest data or credentials offline. No WebSockets or global state library initially.

## 8. Core workflow design

### 8.1 Wedding creation and organizer membership

```mermaid
sequenceDiagram
  actor U as Organizer
  participant A as Next.js API
  participant D as MongoDB Atlas
  U->>A: Create wedding
  A->>A: Validate session and input
  A->>D: Transaction: wedding + Admin membership
  D-->>A: Commit / uniqueness conflict
  A-->>U: Wedding created / conflict
  U->>A: Invite partner or manager
  A->>D: Store single-use invitation and email job
  A-->>U: Invitation queued
```

The membership constraint prevents simultaneous create/join requests from giving one account two active weddings. The invitation acceptance transaction validates recipient, token expiry, status and intended role. Removal immediately revokes wedding access; historical expenses and completed work are preserved. Unfinished tasks may be unassigned or reassigned. Membership updates and last-Admin changes use the shared guard described in §5.3. Never perform external network calls inside a database transaction.

### 8.2 Guest invitation and RSVP

Organizer creates or imports a guest, selects invited events and allowed companions, issues a unique link, and emails it or shares it manually. A guest opens the valid link without login; the server returns only the intended guest-facing DTO. The guest submits Accepted or Declined and a nonnegative integer accompanying count within the allowance. One atomic update replaces the existing response; pending and declined invitations contribute zero attendees. Accepted count equals one plus companions. One response applies to all invited events, so per-event totals can derive from accepted groups linked to each event. The organizer may override after the deadline. Validate deadline in wedding timezone, invitation version and allowance at write time; do not trust a count calculated by the browser. Changing an accepted invitation's event set requires explicit confirmation. Revocation stops new access; revoked/deleted guests are excluded from active invitation metrics. Repeated submissions cannot inflate totals. Resending does not reset RSVP.

### 8.3 Website publishing and livestream

A website is a configuration document rendered by one of three React themes: Royal Traditional, Floral Romance or Modern Minimal. All websites use the same app; no generated per-wedding deployments. The initial slug derives from normalized couple names and date where present; reserve unique values atomically and retry collisions with a suffix. Keep published slugs stable when dates change. A draft preview requires organizer access. Publish explicitly selects visible sections and event details; public pages never include organizer records or private media. Invitation-only sites require valid invitation context. Unpublishing or suspending must remove public access immediately at the application layer, including invalidation if caching is introduced. YouTube integration accepts supported video/stream URLs, extracts a validated video ID and builds a known embed URL rather than accepting arbitrary iframe HTML. Provide a direct viewing fallback. Unlisted streams are shareable outside the app and cannot be made fully private by embedding them behind a token.

### 8.4 Dashboard and financial integrity

The dashboard derives its values from tenant-scoped queries/aggregations: task completion, overdue items, actual recorded expenses, issued invitation and response counts, confirmed attendees, upcoming events and vendor status. Define response rate as accepted plus declined divided by active issued invitations, and handle zero denominators. Vendor agreed cost never creates or increments an expense. Use the same expense predicates for the list, summaries and expense CSV, including payment method and search. Pagination and sort apply to the list only. Calendar items derive from event dates and task deadlines, not duplicated event storage. UTC instants plus wedding IANA timezone (default Asia/Kolkata) govern timed events; date-only values use an explicit local-date representation. Validate start/end ordering and allow overlapping ceremonies.

## 9. Media architecture

### 9.1 Object storage boundaries

Use Cloudflare R2 with a private bucket, AWS SDK v3 and signed GET/PUT URLs. Separate temporary and final object keys; generate IDs server-side. Store file ownership, weddingId, album, size, format, status, object keys and timestamps in MongoDB. Public wedding cover assets must be explicitly published; keep private originals, receipts and galleries private. A separate public asset configuration or dedicated derivatives may be used, with revocation semantics tested. Do not expose public bucket URLs for private media.

```mermaid
sequenceDiagram
  actor B as Browser (organizer/guest)
  participant A as Next.js API
  participant D as MongoDB
  participant R as R2 private bucket
  B->>A: Authorize upload (metadata)
  A->>D: Reserve quota + pending photo
  A-->>B: Short-lived signed PUT URL
  B->>R: PUT file to temporary key
  B->>A: Finalize upload
  A->>R: Inspect object, read bounded bytes
  A->>A: Sharp decode / validate / resize
  A->>R: Write immutable final image + thumbnail
  A->>D: Mark available + reconcile bytes
  A-->>B: Available or processing status
  B->>A: Request gallery media
  A-->>B: Short-lived signed GET URLs
  B->>R: Download media directly
```

Figure 4. Photo upload and retrieval. The bytes travel directly to storage on upload/download; processing fetches a bounded object server-side. R2 supports presigned operations [3]; Vercel imposes payload and runtime limits [2].

### 9.2 Validation and lifecycle

1. Authorize organizer or shared gallery token; verify wedding and upload permission. Reserve expected storage atomically; issue a short-lived PUT for an unpredictable temporary key and a matching content type where supported. Configure exact allowed browser origins and methods in R2 CORS.
2. Finalization verifies object existence, actual length and allowed size; never trust client metadata alone. Signed PUT URLs do not by themselves guarantee a size ceiling. Reject oversized objects and clean them up. Use short expiry, request limits and global cost controls to reduce temporary-upload abuse.
3. Read a bounded object, verify actual content by decoding, limit dimensions/pixel count and processing concurrency; reject unsupported/corrupt files. Start with JPEG, PNG and WebP; clearly explain unsupported HEIC or other formats. Use Sharp to create optimized previews and strip unnecessary metadata from guest-visible derivatives.
4. Write final bytes to an immutable key not writable by the original presigned URL; ensure the validated bytes and published bytes are the same. Update MongoDB state idempotently only after required objects exist. Keep the original where permitted, with a documented download/privacy policy. Publish automatically after successful technical validation, not before. No human moderation queue.
5. On failure mark Failed, release reserved capacity and delete temporary objects; recover interrupted finalization using the same bounded job mechanism or an idempotent retry. Reconcile final objects and metadata on partial failures. Use storage lifecycle rules and a periodic cleanup sweep for abandoned staging objects.

Statuses: Uploading → Processing → Available; Failed and Deleted are terminal outcomes for an attempt. Guest uploads may be disabled at any time. Organizers can delete images and regenerate the shared gallery link; retain a basic abuse-report/support mechanism. No video hosting or AI moderation. Media requests must authorize wedding, album and photo scope before issuing signed GET URLs; use a short expiry (e.g. 5 minutes) and private cache controls. Already downloaded files cannot be recalled.

### 9.3 Capacity and processing policy

Proposed initial maximum file size 15 MB, batch of up to 20 uploads, two concurrent client uploads and a configurable image pixel limit. These are defaults to benchmark, not guaranteed entitlements. Process one or a small number of images per invocation within a strict wall-clock and memory budget; return 202 and poll if processing cannot complete in the finalization request. Persistent state and a recovery trigger are mandatory for asynchronous processing. Benchmark Sharp on Vercel under a representative deployed workload; if processing cannot meet limits, lower limits or move the processor to a separately scaled runtime only when required. Receipts use separate restricted upload rules and never become guest-visible.

Expense receipts initially accept validated JPEG, PNG and WebP images. Media permissions remain separate from the wedding sharing links.

## 10. Lightweight email and background processing

### 10.1 Email delivery scope

Resend and React Email handle password recovery, organizer invitations, wedding invitations/resends, and manual RSVP reminders. RSVP confirmation emails are deferred; the guest page confirms the saved response. No registration verification, automated reminder scheduler, SMS or automated WhatsApp. Use a verified sender domain, SPF/DKIM and an appropriate DMARC policy. Provide manual link sharing as a fallback. Protect recipient data and avoid exposing other recipients. Honor optional reminder opt-outs and suppress known permanent bounces/complaints. Confirm explicit user action before large sends.

Organizers review ready and skipped recipients before confirming a campaign. Individual and bulk requests use the same tenant-scoped transaction to guard against overlapping delivery. Manual reminder follow-ups become eligible 24 hours after provider acceptance, subject to current RSVP status, opt-out, credential validity, and quotas. Visit and RSVP access use the guest invitation credential. Organizer invitations continue to require mailbox verification.

### 10.2 Persistent bounded jobs

```mermaid
flowchart TD
  U[Organizer: Send all] --> A[API validates recipients + quotas]
  A --> D[(MongoDB delivery records and immutable batch jobs)]
  A --> Q[Return 202 + campaign ID]
  Q --> P[Bounded after execution]
  C[Protected cron / authorized continue] --> P
  P --> L[Atomic claim with lease]
  L --> R[Resend batch API]
  R --> S[Persist provider IDs and results]
  S --> D
  R -->|Temporary failure| T[Retry with backoff]
  T --> D
  R -->|Ambiguous beyond dedupe window| X[Needs reconciliation]
  X --> D
  W[Signed provider webhook] --> S
```

Figure 5. Durable email execution. No dedicated worker or Redis. A campaign is a logical grouping of batch jobs; it need not be a complex standalone entity.

For 1,000 recipients, start with batches of 25 (40 batches); configurable size remains below provider limits. Store immutable recipient/delivery IDs, template inputs or a stable encrypted payload reference, provider idempotency key, state, attempt count, nextRunAt, lease expiry and claim identifier. Enqueue durably before returning 202. Enforce request-level idempotency so repeated clicks do not duplicate a campaign; deliberate resends create a new authorized delivery intent. A worker claims one eligible job atomically via conditional update; expired leases can be reclaimed. Finish only if the current lease identifier matches. Limit processing to the remaining invocation duration, use provider timeouts, and yield before timeout. Recover via authenticated cron or organizer-triggered continuation scoped to that wedding; polling progress is read-only. Cron uses a server secret and never accepts arbitrary job parameters. No unbounded loops or fire-and-forget promises outside supported execution hooks.

### 10.3 Delivery correctness

Distinguish queued, processing, provider-accepted, delivered, retryable, permanent failure and uncertain outcome; provider acceptance is not actual delivery. Check invite revocation, wedding suspension, suppression status and quota before sending. Freeze the batch membership and exact payload once attempted: retries reuse the same provider idempotency key and unchanged payload. If a recipient becomes ineligible after an ambiguous attempt, reconcile before any new send; never blindly rebuild an attempted batch with a different key. Resend's batch idempotency window is currently 24 hours [5]. If the provider may have accepted a batch and the window expires, mark uncertain and require reconciliation or explicit operator decision, rather than claiming exactly-once delivery. Known temporary failures use bounded exponential backoff (three retries proposed); permanent errors do not retry automatically. Handle rate limit responses and daily/monthly quota exhaustion by deferring, not spinning. Reserve global and per-wedding sending quota atomically; preserve allowance for password recovery and organizer invites. Process signed webhook events idempotently and tolerate duplicate/out-of-order events; keep state transitions monotonic where applicable.

The initial recovery worker stores delivery state in `password_reset_deliveries`. Its quota reservation commits with the delivery’s UTC quota window marker, so a retry in that window reuses the reservation. Before enabling organizer email, introduce the shared delivery and jobs schemas alongside the legacy recovery path, and preserve existing provider IDs and webhook deduplication during the transition.

### 10.4 Scheduling and operational constraints

Next.js `after()` can start immediate bounded work but is not a durable worker and remains inside the platform execution duration [1]. MongoDB is the source of truth. Vercel Hobby cron runs at most daily per job; higher scheduling frequency requires a suitable plan [2]. A continuation action may process more work while the organizer is active, with authorization and leases. If the browser closes, pending jobs remain durable and wait for the next permitted trigger. Do not promise delivery within minutes on a free-tier deployment. Use the same simple processor for expired uploads and retention cleanup only as needed. Scheduled maintenance is distinct from automated guest reminders, which remain out of scope.

## 11. External integrations

| Provider | Responsibility | Failure and cost policy |
|---|---|---|
| Resend | Transactional emails, batches, delivery webhooks | Timeouts, retries, signed events, suppression, quotas; manual share fallback |
| Cloudflare R2 | Private photos, thumbnails, receipts | Signed URLs, retryable uploads, storage reservation, orphan cleanup, recovery |
| Google Places API (New) | Vendor discovery and place lookup | Server key restrictions, field masks, timeouts, billing alerts, per-wedding/global limits |
| YouTube | External livestream or recording | Known embed URL, fallback link; no native video processing |
| WhatsApp | Manual share action | URL-encoded message and invitation link; no automated API |
| Google Maps | External navigation links | Validated directions URL or encoded address; no interactive map required |

Use structured location fields for wedding/event/vendor records: venue name, address lines, locality, city, district, state, PIN code, country, optional latitude and longitude, optional Place ID and Maps URL. Validate latitude [-90,90] and longitude [-180,180]. Use a selected wedding location by default; support event venue, manually selected city/locality or permission-based current coordinates. Resolve locations through permitted provider calls or organizer-supplied data; text search is a fallback when coordinates are unknown. GeoJSON [longitude, latitude] and 2dsphere indexes are deferred until actual local geospatial querying is required. Google Places search results are transient provider content; store permitted identifiers (Place IDs) and independently supplied organizer data rather than copying restricted business details or coordinates indefinitely. Display required attribution for list results and use a field mask to control billing [6].

## 12. Security and privacy architecture

| Threat / failure | Required control |
|---|---|
| Broken object-level authorization | Tenant-scoped queries, related ID checks and explicit guest DTOs; test foreign IDs on every module |
| Credential theft / pre-registration | Argon2id, secure cookies, mailbox claim for unverified accounts, session revocation and rate limits |
| CSRF / XSS | Same-origin checks and CSRF protections on cookie-authenticated mutations, safe React output, CSP and restrictive framing |
| NoSQL injection | Zod validation, explicit allowlisted query/update fields; never spread raw request bodies into filters |
| Token leakage / guessing | Random scoped secrets, protected storage, expiry/revocation, no-store, referrer controls, redacted logs |
| Anonymous uploads / cost abuse | Quota reservations, file-content checks, bounded dimensions, immutable final objects, cleanup and report/delete |
| Spam / provider suspension | Account, wedding and global quotas, controlled high-volume sending, suppression and sender-domain configuration |
| SSRF / arbitrary embeds | Fixed provider endpoints, validate external URLs, no fetching arbitrary user-supplied URLs |
| Replay / concurrency | Idempotency, conditional updates, transaction guards and processing leases |
| Secret exposure | Server-only environment variables; least privilege service credentials; rotate compromised keys |
| Platform operator misuse | Separate permissions, restricted access and traceable security-relevant operations |

Use HTTPS everywhere. Define CSP to allow necessary YouTube framing and R2 connections, restrictive frame-ancestors, safe content types and sensible security headers. Restrict R2 CORS to known origins. Do not expose guest contact details, internal tasks or expenses in public payloads. Do not log raw request URLs containing tokens, passwords, JWTs, guest emails or storage signed URLs. Provider-level request logging/retention must be reviewed too. No third-party analytics in MVP. Use MongoDB-backed atomic counters for sensitive rate limits rather than process-local counters, with expiry checked at request time. Retain security/operational logs without building a user-facing activity log.

Completed weddings remain accessible under configurable retention. On deletion or suspension, immediately revoke app access and stop email and upload jobs. Suspension invalidates pending organizer invites, personalized guest tokens, and the shared gallery link by incrementing a dedicated credential version. Restoring the wedding preserves that version and requires explicit reissuance or rotation for affected credentials. Deletion uses idempotent cleanup according to published policy. Do not purge the tenant root until dependent cleanup is complete. Define account deletion and membership removal separately; preserve legitimate wedding history without exposing removed users' unnecessary personal information. Document data export, retention windows, privacy notice and applicable Indian data protection obligations before project completion. This document does not constitute a legal compliance assessment.

## 13. Deployment and infrastructure

One GitHub repository deploys a single full-stack Next.js project to Vercel. Route Handlers requiring Mongoose, Sharp or Argon2id use Node.js runtime, not Edge. Choose mutually supported stable Next.js and Node.js LTS versions at initialization; validate native module deployment. Prefer application and database regions geographically close to each other and the target audience where supported. Vercel handles HTTPS, deployment routing and function scaling; no Docker or manually managed load balancer initially. Use GitHub Actions for lint, type checking, unit/integration tests and build; critical E2E checks against isolated test data, with scoped hosted smoke tests. Promote only passing changes. Roll back application releases with attention to backward-compatible data/index migrations.

| Environment | Isolation |
|---|---|
| Local development | Existing shared Atlas connection and credentials. Skip automatic collection and index initialization on shared Atlas. Automated writes and destructive checks use existing isolated fixtures with loopback providers. |
| Optional test deployment | Separate credentials and disposable test data if needed; email recipients restricted and production jobs inaccessible |
| Production | Same Atlas database as local development, with dedicated runtime credentials, private production storage, real sender domain, and quota enforcement. |

The shared database is a production data boundary. Require an explicit isolated fixture target for tests and rehearsals, and verify startup cannot create collections, build indexes, or mutate shared data. Shared writes and migrations require explicit approval. See [database environments and migrations](DATABASE_DESIGN.md#12-database-deployment-and-migrations).

Use the variable names in [the configuration template](../.env.example), including `MONGODB_URI`, `APP_ORIGIN`, `AUTH_ACCESS_SECRET`, `AUTH_REFRESH_SECRET` and `CRON_SECRET`. Validate configuration at startup/first use; keep `.env.example` free of real values. Only explicitly safe client configuration may use `NEXT_PUBLIC_` variables. Use least-privileged MongoDB and R2 credentials, TLS, and review Atlas network access settings for Vercel's egress model; do not assume static outbound IPs on free hosting.

### 13.1 Free-first deployment constraints

| Resource | Reference allowance / limitation |
|---|---|
| Vercel Hobby | Provider eligibility applies [2]. Vercel Schedules allows a 15-minute cadence and has a 15-minute Hobby jitter window [10]. |
| Atlas Free | 512 MB for data and indexes; operational limits; not a production backup strategy [7] |
| R2 Standard | 10 GB-month free allowance, plus operation allowances; excess usage billed [4] |
| Resend Free | 100 transactional emails/day; 3,000/month; per-account, not per-wedding [5] |
| Google Places | SKU-based usage and applicable allowances; billing and key restrictions required [6] |

Provider limits are subject to change and must be rechecked before deployment. Confirm provider eligibility, current usage and quota headroom for the configured workload. For 1,000 invitation recipients, the Resend free daily limit alone implies at least ten quota days if all allowance is available; password recovery, reminders and other weddings extend this. Batching reduces request overhead, not recipient quota. A wedding with 5,000 photos averaging 2 MB requires about 10 GB before thumbnails and receipts. Set both account-wide and per-wedding limits, track storage and API usage, and reserve capacity before writes. Track actual usage and apply configured quotas.

## 14. Scalability, reliability and operations

### 14.1 Planning workload (not measured capacity)

| Dimension | Design target |
|---|---:|
| Organizers per wedding | 10 |
| Events / tasks per wedding | 30 / 500 |
| Vendors / expenses per wedding | 100 / 1,000 |
| Guest invitation groups per wedding | 1,000 |
| Photos per wedding | 5,000 |

Initial entitlement examples: 2 GB per wedding, 15 MB per photo, 20-photo batch, configurable 25-email batch and quotas for vendor search, uploads and sending. These are deliberately independent of the design workload. At 10 weddings × 5,000 photos × 2 MB, originals alone occupy about 100 GB (decimal). No concurrency or throughput guarantee until load testing. Estimate database size from measured representative documents plus indexes; avoid inferring capacity from raw photo count alone. Test bursty guest RSVP and gallery traffic, not only average usage.

### 14.2 Scaling path

Phase 1: one Next.js application, managed DB and object storage, bounded MongoDB jobs. Use indexes, projected queries, pagination, thumbnail loading and controlled parallelism. If measurements show a bottleneck, tune queries, pools, request budgets and existing job limits first. Changes to infrastructure require a separate decision supported by observed latency, failures or capacity limits. No automatic migration to microservices. Horizontal Vercel scale requires stateless request handlers and shared durable sessions, rate limits and job state; do not rely on local filesystem or memory for persistent application data.

### 14.3 Reliability and recovery

Use timeouts and explicit failure responses for external services. Preserve planning functionality when Places, Resend or YouTube fails; expose retry or manual alternatives. If Atlas is unavailable, fail closed on private data and return a retryable service error; do not serve stale authorized data without permission checks. Jobs retain pending state across restarts. Upload completion and delete workflows use compensating cleanup because MongoDB and R2 cannot participate in one atomic transaction. Production recovery time and data-loss guarantees remain unverified. Dedicated backups and restore drills are outside the current completion scope. Retention windows and incident response ownership require approval before project completion.

### 14.4 Basic logging and operational visibility

Use a shared JSON logging utility built on standard server console logs. Include timestamp, level, request ID, operation name, outcome, duration and sanitized error code. For jobs include internal batch ID, attempt and status; never raw tokens, recipient details or signed URLs. Use Vercel runtime logs and Atlas built-in metrics, plus provider dashboards for storage, emails and discovery costs. `/api/health` returns minimal liveness only; operational checks may verify DB access internally. No Sentry, Datadog, product analytics or custom observability stack. The platform operator needs visibility into suspended accounts, stuck jobs, failed deliveries, quota consumption and abuse reports; simple protected views or scripts are sufficient. Define retention for operational records and clean them periodically.

## 15. Testing strategy and completion gates

| Test level | Approach and critical coverage |
|---|---|
| Unit | Vitest: RSVP math, integer money, token rules, date handling, status transitions, validation and retry logic |
| Component | React Testing Library: forms, empty/error states, role-aware controls, accessible RSVP |
| Integration | Real isolated MongoDB replica set/Atlas test database: unique indexes, transactions, last-Admin guard, cross-tenant CRUD, concurrent quota and job claims |
| Provider integration | Mock adapters for routine tests; controlled R2/Resend/Places smoke tests and webhook signature cases |
| End-to-end | Playwright: signup/create/join, task and expense flows, invite/RSVP, website visibility, gallery upload/revocation, mobile layout |
| Performance | Seed workload targets; measure database queries, API p95, media processing memory/time, bulk jobs and concurrent guest access |
| Security | Pre-registration attack, refresh rotation races, CSRF, IDOR, revoked links, oversized/decompression-risk uploads, duplicate sends, CSV formula injection |
| Recovery | Reclaim expired job leases, reconcile ambiguous sends, restore database/media, simulate provider outages and deletion interruptions |

Completion gate: all P0 product workflows and critical security tests pass; P1 features completed or explicitly deferred; PRD amendments recorded; no known critical cross-tenant exposure; automated environment isolation confirmed; sender domain configured; provider plans/quotas verified; storage cleanup tested; privacy and retention terms published; basic operational controls available. Measure performance and availability against the targets rather than claiming them before testing. Confirm unverified-account outbound email safeguards and hosting eligibility before completion.

## 16. Implementation sequence

| Milestone | Deliverables and exit criteria |
|---|---|
| 1. Foundation | Next.js, lint/test CI, MongoDB connection, schemas/index scripts, auth/session flows, wedding membership, authorization. Two organizers can safely share one wedding. |
| 2. Planning | Events, tasks/checklists, calendar, expenses, vendor records and dashboard. Financial and tenant tests pass. |
| 3. Guest workflows | Guest CSV, tokens, RSVP, email templates, durable batches, manual share and reminders. Login-free response works with correct counts. |
| 4. Website | Three themes, stable slugs, preview/publish, public/invitation-only visibility, YouTube. Private events remain restricted. |
| 5. Media | R2 direct uploads, Sharp processing, albums, shared QR, private downloads, quota and deletion. Validated guest photos publish without manual approval. |
| 6. Settings, reports and operations | Exports, PWA, account and wedding settings, minimal platform operations, logging, and policy pages. Google Places remains deferred. |
| 7. Hosted Acceptance | Verify actual provider and organizer/guest workflows. Confirm automatic cleanup reaches its terminal state. |
| 8. Final Quality Assurance & Project Completion | Complete the approved shared-database safeguards, policy, reliability, usability and final deployment checks in the [roadmap](IMPLEMENTATION_ROADMAP.md). |

Implement security, validation, tests and basic logging within each milestone throughout development. Do not introduce Docker, Redis, dedicated queues, external observability or analytics simply to make the stack appear more advanced.

## 17. Risk register and outstanding decisions

| Risk | Mitigation / decision needed |
|---|---|
| Unverified identity | Mailbox claim on invitation conflicts, session revocation; define support path for pre-existing membership |
| Anonymous gallery abuse | Validated files, quota, short-lived links, immediate delete/disable/report; accept shared-link forwarding risk |
| Serverless execution limits | Direct R2 transfers, bounded processing, persistent jobs and tested recovery; upgrade scheduling as needed |
| Duplicate/uncertain email sends | Durable immutable batches, provider idempotency window, reconciliation for ambiguous outcomes |
| Free-tier capacity / hosting terms | Verify provider eligibility, usage and capacity before completion. |
| Provider data restrictions | Places attribution and permitted storage; do not persist prohibited content |
| Data loss | Migration safeguards, transparent retention and documented recovery limitations |
| Native module compatibility | Test Sharp/Argon2id on selected Vercel Node runtime before committing versions |
| Solo development scope | Incremental milestones, install dependencies only when used, freeze MVP boundaries |

Implementation defaults introduced here (not separately product-approved): cookie/token details, refresh concurrency policy, atomic guards, upload concurrency, idempotency/reconciliation policy, and API latency targets. They implement the agreed architecture and should be reviewed during detailed design. Remaining configuration: final package versions, physical schemas/indexes, API contracts, production domain and region, sending enablement policy, provider plans, quotas, retention/deletion timelines, supported file types after device testing, and actual budget. These do not block foundation development but the applicable completion gates must be satisfied before sign-off.

## 18. Follow-on technical deliverables

1. Database Design & Schema Document: physical collections, Mongoose schemas, indexes, constraints, relationships, migrations and data lifecycle.
2. API Design & Specification: endpoint inventory, authentication, request/response schemas, errors, pagination, idempotency and OpenAPI.
3. UI/UX Specification: route map, screen inventory, component/design system, responsive and accessible flows.
4. Low-Level Design: module interfaces, auth and token algorithms, job state machine, upload logic, tests and failure handling.
5. Implementation roadmap and project initialization: prioritized work items, repository setup, environments and CI.

## 19. Technical references

Provider documentation consulted for architectural constraints (recheck plan-specific values before completion):

- [1] Next.js: Backend for Frontend — https://nextjs.org/docs/app/guides/backend-for-frontend ; after — https://nextjs.org/docs/app/api-reference/functions/after
- [2] Vercel: Function limitations — https://vercel.com/docs/functions/limitations ; terms — https://vercel.com/legal/terms
- [3] Cloudflare R2: Presigned URLs — https://developers.cloudflare.com/r2/api/s3/presigned-urls/
- [4] Cloudflare R2: Pricing — https://developers.cloudflare.com/r2/pricing/
- [5] Resend: Pricing — https://resend.com/pricing ; batch API idempotency — https://resend.com/changelog/batch-idempotency-keys
- [6] Google Places: Policies and attribution — https://developers.google.com/maps/documentation/places/web-service/policies ; overview — https://developers.google.com/maps/documentation/places/web-service/overview/
- [7] MongoDB Atlas: Cluster management — https://www.mongodb.com/docs/atlas/manage-clusters/ ; free limits — https://www.mongodb.com/docs/atlas/reference/free-shared-limitations/
- [8] Next.js: Server and Client Components — https://nextjs.org/docs/app/getting-started/server-and-client-components
- [9] OWASP: Password Storage Cheat Sheet — https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html

- [10] Vercel Schedules: Limits — https://vercel.com/docs/schedules/limits

**End of document — SDAD v1.0**
