# Make My Marriage
## API Design & Specification Document (APISD)

**Version:** 1.0  
**Date:** 25 November 2026  
**Status:** Proposed implementation baseline, pending implementation and contract tests  
**Product baseline:** PRD v1.0, as amended by approved architecture decisions  
**Technical baselines:** SDAD v1.0 · DDSD v1.0  
**Architecture:** Full-stack Next.js modular monolith · Node.js · TypeScript · REST · Zod · MongoDB Atlas / Mongoose  
**Scope:** V1 deployed application

---

## 1. Executive summary

Make My Marriage exposes explicit, versioned REST APIs within the same Next.js application that renders its frontend. These APIs support authenticated organizers (Admin and Manager), login-free guests using scoped credentials, public wedding website visitors, restricted platform operators and internal integrations. No Express/NestJS service, Redis, separate worker deployment, WebSockets, guest accounts, mandatory signup verification, manual photo approval or product analytics are introduced.

Wedding is the tenant boundary. A user has at most one active wedding membership. All tenant IDs used in database predicates are derived from an authenticated membership or verified guest credential, never from an untrusted body parameter. Organizer operations share ordinary planning permissions; membership administration and destructive workspace operations are Admin-only. Guests have narrowly scoped access to their own invitation and one shared wedding gallery credential, not organizer access.

This specification defines endpoint routes, request/response DTOs, authorization, status codes, validation, concurrency, asynchronous workflows and failure behavior. It is a design contract, not a running API or a complete generated OpenAPI bundle. The subsequent implementation must create Zod schemas and OpenAPI definitions from these contracts, test them against the real database and providers, and resolve the explicitly marked defaults before launch.

## 2. Architecture and API boundaries

| Area | Selected approach |
|---|---|
| HTTP server | Next.js App Router Route Handlers, Node.js runtime |
| Application API base | `/api/v1` |
| Internal scheduled route | `/api/internal/jobs/process` |
| Liveness | `/api/health` |
| Client transport | Same-origin HTTPS, JSON by default |
| Authentication | Custom email/password; short-lived access JWT and rotating refresh JWT backed by MongoDB sessions |
| Browser credentials | Secure HttpOnly cookies; no JWT in browser storage |
| Authorization | Current membership, role, lifecycle and tenant-scoped queries |
| Request validation | Zod strict schemas; explicit DTO projection |
| Persistence | Mongoose / MongoDB Atlas |
| File transfer | Presigned direct PUT / GET using private Cloudflare R2 objects |
| Email | Resend / React Email; persistent bounded MongoDB batches |
| API documentation | OpenAPI 3.1, generated or maintained alongside validated contracts |
| Frontend state | TanStack Query; no real-time transport |

```mermaid
flowchart TD
    O[Organizer browser] --> H[Next.js Route Handlers]
    G[Guest browser] --> H
    P[Public website visitor] --> H
    S[Server Components] --> L[Authorized domain services]
    H --> V[Authentication / scoped token / Zod]
    V --> L
    L --> D[(MongoDB Atlas)]
    L --> R[Cloudflare R2 signing and processing]
    O -->|Presigned PUT / GET| R
    G -->|Presigned PUT / GET| R
    L --> Q[Persistent jobs]
    Q --> D
    C[Vercel Cron / bounded after] --> Q
    Q --> E[Resend]
    L --> M[Google Places]
    E -->|Signed webhook| H
```

Route Handlers translate HTTP to validated commands. Domain services own permissions and business rules; repositories scope queries and use Mongoose models. Server Components may call the same services directly with a trusted context for reads. They must not bypass the checks implemented for HTTP. Client-side mutations use REST endpoints. Route groups for the UI do not change public URL paths.

## 3. HTTP contract and common conventions

### 3.1 Path and method conventions

- All routes below are relative to `/api/v1` unless an absolute path is shown.
- Collection nouns are plural and lowercase; route actions use kebab-case (`/rotate`, `/publish`, `/continue`).
- GET is read-only from a business perspective: opening an invitation or reset link does not consume it, and opening an email cannot accept membership or RSVP. A metered provider lookup may consume quota.
- POST creates resources or performs commands; PATCH changes supplied fields; PUT replaces a bounded singleton such as an RSVP; DELETE removes or initiates deletion.
- The singleton `/weddings/current` resolves the active wedding through the caller's membership. Child routes do not require a caller-supplied `weddingId`.
- The API must reject unknown fields and unknown query keys instead of passing them to Mongoose. IDs are 24-character hexadecimal ObjectId strings; opaque tokens and provider IDs are separate types.
- Successful creations return 201 and a Location header where a readable resource URL exists. Queued work returns 202 with current persisted status and a progress URL when one is available. A 204 response has no body.

### 3.2 Success envelope

```ts
interface ApiSuccess<T> { data: T; }
interface OffsetPage<T> {
  data: T[];
  meta: { page: number; limit: number; total: number; totalPages: number };
}
interface CursorPage<T> {
  data: T[];
  meta: { limit: number; nextCursor: string | null; hasMore: boolean };
}
```

Example: `GET /api/v1/events?page=1&limit=20` → 200.

```json
{
  "data": [{
    "id": "674000000000000000000001",
    "name": "Wedding ceremony",
    "status": "SCHEDULED",
    "visibility": "INVITED_GUESTS",
    "localStartDate": "2027-02-14",
    "startsAt": "2027-02-14T13:30:00.000Z",
    "revision": 0,
    "createdAt": "2026-11-25T10:00:00.000Z",
    "updatedAt": "2026-11-25T10:00:00.000Z"
  }],
  "meta": {"page": 1, "limit": 20, "total": 1, "totalPages": 1}
}
```

This is a shortened example of the EventDTO. JSON examples use fictional identifiers and dates. No secret, raw Mongoose object, `_id`, `__v`, provider payload or server-side credential is returned.

### 3.3 Error envelope

```ts
interface ApiError {
  error: {
    code: string;
    message: string;
    requestId: string;
    details?: Array<{ field?: string; code: string; message: string }>;
  };
}
```

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Some fields are invalid.",
    "requestId": "req_example_01",
    "details": [{"field": "amountInPaise", "code": "OUT_OF_RANGE", "message": "Amount must be a positive safe integer."}]
  }
}
```

| HTTP | Meaning | Typical codes |
|---:|---|---|
| 200 | Successful read or update | — |
| 201 | Resource created | — |
| 202 | Durable asynchronous work accepted | — |
| 204 | Completed without representation | — |
| 400 | Malformed JSON, invalid cursor or query syntax | `BAD_REQUEST`, `INVALID_CURSOR` |
| 401 | Missing/invalid organizer authentication | `AUTH_REQUIRED`, `ACCESS_EXPIRED`, `SESSION_REVOKED`, `INVALID_CREDENTIALS` |
| 403 | Authenticated but disallowed | `FORBIDDEN`, `ADMIN_REQUIRED`, `WEDDING_SUSPENDED`, `BULK_EMAIL_DISABLED`, `CSRF_REJECTED`, `REAUTH_REQUIRED` |
| 404 | Resource absent or not accessible in caller scope | `NOT_FOUND`, `LINK_UNAVAILABLE` |
| 405 | Unsupported HTTP method | `METHOD_NOT_ALLOWED` |
| 409 | Conflict with current state | `ACTIVE_WEDDING_EXISTS`, `LAST_ADMIN`, `REVISION_CONFLICT`, `SLUG_TAKEN`, `IDEMPOTENCY_CONFLICT`, `DEPENDENCIES_EXIST`, `ACCOUNT_CLAIM_REQUIRED`, `INVITATION_NOT_READY`, `RSVP_CLOSED`, `QUOTA_EXCEEDED` |
| 413 | Request or declared file too large | `PAYLOAD_TOO_LARGE` |
| 415 | Unsupported content type | `UNSUPPORTED_MEDIA_TYPE` |
| 422 | Parsed input fails field or domain validation | `VALIDATION_ERROR`, `INVALID_DATE_RANGE`, `INVALID_REFERENCE`, `GUEST_LIMIT_EXCEEDED`, `INVALID_YOUTUBE_URL` |
| 429 | Rate limit or time-window quota | `RATE_LIMITED`, `EMAIL_RATE_LIMITED`, `PLACES_RATE_LIMITED` |
| 500 | Unexpected server error | `INTERNAL_ERROR` |
| 502 | Invalid upstream response or upstream failure | `PROVIDER_ERROR` |
| 503 | Temporarily unavailable dependency | `SERVICE_UNAVAILABLE` |

Return `Retry-After` for retryable rate limits or temporary outages when a retry time is known. Do not expose stack traces, MongoDB error details, credential values, recipient lists from other weddings, or whether a foreign resource ID exists. Expired, invalid and revoked guest credentials use the same 404 response. For a known valid guest link, a closed RSVP deadline returns 409 rather than concealing it as a missing link.

### 3.4 Headers, cache and content types

| Header | Policy |
|---|---|
| `Content-Type` | `application/json` for JSON commands; CSV routes explicitly accept/return `text/csv` |
| `Accept` | JSON by default; explicit CSV or HTML for reports |
| `X-Request-Id` | Server generated or safely validated correlation value; returned on all API responses |
| `Idempotency-Key` | Required for campaign creation and checklist application; format 16–128 URL-safe characters |
| `Cache-Control` | `private, no-store` on auth, organizer, guest token, upload and signed URL responses |
| `Referrer-Policy` | `no-referrer` on private/token pages; no third-party scripts receiving tokens |
| `Origin` | Check expected same-origin for unsafe browser requests, including login/signup/refresh; reject unexpected origins |
| `Retry-After` | Include when meaningful for 429/503 |

Do not opt private endpoints into shared Next.js/CDN caches or service-worker caching. Public wedding pages are dynamic initially; controlled caching requires proven unpublish and visibility invalidation. CORS is not a substitute for authorization. R2 has its own restricted browser CORS configuration. Provider webhooks and cron use independent authentication, not browser CSRF checks.

### 3.5 Pagination and filtering

Offset lists: `page=1`, `limit=20` default, limit 1–100. `total` counts matching records only within the caller's wedding. Empty result: data `[]`, total and totalPages 0. Unsupported sort/filter keys return 400/422. Default order is stable with `id` tie-breaker. Search `q` is a trimmed literal search of at most 100 characters; escape regex characters and bound query cost. No raw filters, aggregation stages or Mongo operators accepted.

Cursor lists: `limit=30` default, max 100; `cursor` is a server-signed opaque continuation containing last sort tuple and scope/filter fingerprint (not a credential). Stable order `(createdAt DESC, _id DESC)` for galleries. Invalid or mismatched cursor returns 400. Cursor pagination is not a historical snapshot; clients can refresh after mutations. No cursor/offset mixing. Export endpoints are separately bounded and do not accept arbitrary page sizes.

### 3.6 Types, validation, nulls and concurrency

`Id` = ObjectId string. `LocalDate` = valid Gregorian `YYYY-MM-DD`. `Instant` = RFC 3339 timestamp with offset, normalized to UTC ISO string on response. `Int` = safe nonnegative integer unless a narrower bound is stated. `Email` = trimmed syntactically valid email, max 254; normalize lower-case for comparisons. `Token` = opaque 32-byte random URL-safe credential; do not log. All enums are case-sensitive uppercase. Monetary inputs use integer paise, max 10^12 per record, strictly positive for expenses; UI converts a validated decimal rupee string to paise. Currency INR only.

Required fields lack `?`. Optional values are normally omitted from responses. An omitted PATCH field is unchanged. `null` clears only fields explicitly marked nullable in the endpoint type or table. Required fields, non-clearable enums, and booleans reject `null`. Clear a list with `[]` wherever an empty list is valid. Clear means remove the stored optional value and omit it in subsequent responses. For nested settings, merge only whitelisted supplied fields. Reject empty PATCH and unknown properties. Validate strings, arrays, dates, relationships and entitlement bounds with Zod + services. Default text limits from DDSD: titles 120, person names 100, notes 2,000, category 64, website introduction/welcome 4,000, URLs 2,048, slug 100, phone 32. Event arrays at most 30 unique IDs; guest allowance 0–20 default 5; all configurable product limits enforced server-side.

For resources with DDSD `revision`, update commands require `expectedRevision: Int` (DELETE uses `?expectedRevision=`). Match current revision atomically and increment on mutation. Return 409 with safe current revision on mismatch; client refetches and lets organizer resolve. Do not retry conflicting writes blindly. Lifecycle/membership/credential changes use transactions and generation guards in addition to revisions. Non-revision singleton settings are explicit field-level atomic patches (same-field last writer wins); cross-policy changes serialize on existing wedding guard. All referenced documents must be in the same authorized scope. Completion/expiry timestamps and derived counters are server-owned.

`NullablePatch<T, K>` below means `Partial<Omit<T, K>>` plus optional keys in `K` accepting their original type or `null`. Clearing an event date or time still requires a valid resulting event schedule. A nullable referenced ID clears the relationship without deleting its target.

## 4. Authentication, authorization and security contexts

### 4.1 Access legend used in endpoint tables

| Code | Meaning |
|---|---|
| `PUB` | No account required; public response or auth entry point; rate-limit as appropriate |
| `U` | Valid active user/session; membership not required |
| `O` | Active user/session + active wedding membership (Admin or Manager) + active tenant |
| `A` | O plus Admin role |
| `I` | Valid personalized guest invitation token, matching issued guest/generation and permitted wedding |
| `G` | Current shared gallery token and enabled gallery; album-specific policy for each operation |
| `W` | Published public website or valid invitation scoped to that wedding |
| `P` | Active independently provisioned platform OPERATOR identity; no implicit wedding membership |
| `J` | Internal cron secret, verified in constant time |
| `H` | Verified Resend webhook signature over original raw body |

Roles ADMIN and MANAGER are the only wedding roles. Guests are not users. Managers cannot invite/remove/change other organizers, complete or delete a wedding, or set operational quotas. Both roles can manage ordinary planning data. Platform operators receive minimal operational DTOs, not routine access to private wedding content. For every O/A call resolve membership from authenticated user, check lifecycle, then scope query using `weddingId`. For example:

```ts
const ctx = await requireOrganizer(request);
const input = updateTaskSchema.parse(await request.json());
const task = await tasks.update({
  weddingId: ctx.weddingId, taskId, expectedRevision: input.expectedRevision,
  changes: pickTaskChanges(input)
});
```

Reject mass assignment of `weddingId`, role, `createdByUserId`, internal status, quota counters or encrypted token fields. No access decisions rely on frontend-supplied roles or JWT claims alone.

### 4.2 Session contract

Proposed cookie names: `mmm_access` and `mmm_refresh`. Access JWT lifetime 15 minutes; refresh/session absolute lifetime 7 days. Both host-only HttpOnly cookies; Secure in production; SameSite=Lax or stricter. Access cookie Path=/; refresh cookie Path=/api/v1/auth (allows refresh and logout). Sign distinct token types with jose, verify issuer/audience/algorithm/expiry/type and session/account authVersion. Use Argon2id for password hashing; benchmark settings on Node runtime. Password policy: 8–128 characters, allow spaces and passphrases, no silent truncation, cap bytes before hashing. Secrets never returned in JSON. Logout clears both cookies using matching path/domain flags.

Refresh performs compare-and-swap on stored refresh digest and generation; old valid token reuse revokes family and requires login. Client uses single-flight refresh (including cross-tab coordination where practical). A 401 `ACCESS_EXPIRED` triggers one refresh and one safe retry; `SESSION_REVOKED` clears cache and redirects. Never automatically replay a non-idempotent request after an ambiguous network failure. Access checks validate current session/account/membership; suspension, logout and removal do not wait for token expiry.

```mermaid
sequenceDiagram
    participant B as Browser
    participant A as Auth API
    participant D as MongoDB
    B->>A: POST /auth/login
    A->>D: Validate account and create session
    A-->>B: 200 + HttpOnly cookies + data envelope
    B->>A: Protected API (access cookie)
    A->>D: Check session, account, membership
    A-->>B: Authorized response or 401/403
    B->>A: POST /auth/refresh (refresh cookie)
    A->>D: CAS rotate digest and generation
    A-->>B: 200 + replacement cookies + data envelope
```

### 4.3 Guest and invitation credential handling

The emailed organizer invite, personalized guest invitation, gallery link and recovery token are different scopes. Link opening never consumes a token. Resolve token digest, compare generation/state, check expiry synchronously and verify tenant lifecycle. Store digest and encrypted shareable value only where retrieval is required; never return these fields. Only explicit organizer sharing endpoints return a full link. Route logs must redact token segments; assess provider/platform URL logging before launch. Token pages use no-store, no-referrer and avoid third-party requests that could disclose credentials. An optional clean-URL scoped-cookie exchange can be added after V1 without changing the authorization model. A forwarded link grants its scope to the holder; this is an accepted limitation of login-free access.

### 4.4 Unverified account claim

No signup email verification or OTP. Ordinary signup permits immediate wedding creation. However, an account's matching email alone does not establish ownership of a mailbox. Invite acceptance requires possession of the emailed single-use token. For a previously unproven account, the token holder must set fresh credentials through the claim flow (or use mailbox-based password recovery first), revoke old sessions, bump authVersion and record proof before attaching membership. If recovery or secure claiming establishes ownership that conflicts with an existing active membership, place that membership on a workspace access hold as part of the security transition and revoke old sessions. The held membership continues to occupy the active slot. Reject workspace reads, writes, and automatic transfers until the conflict is resolved through an authorized support process. Return generic guidance without revealing the existing wedding. Define and review the support resolution procedure before enabling these flows with memberships. If an already-proven account exists, accept with a matching authenticated session. New accounts can register through the token-bound flow. Apply rate limits and generic errors. High-volume sending remains controlled by operational approval/quotas, not a mandatory signup verification screen.

## 5. DTO catalog

These TypeScript-style declarations define the wire shape, not physical Mongoose schemas. All timestamps and IDs are serialized. `Base` fields are response-only; `Revisioned` adds optimistic-concurrency revision. For creation use the explicit input declarations in each module; for update use their partial form plus `expectedRevision` if applicable. Defaults are applied by the server. Public projections deliberately omit tenant IDs, internal contact lists, membership details, financial data and storage keys.

```ts
type Base = { id: Id; createdAt: Instant; updatedAt: Instant };
type Revisioned = Base & { revision: Int };
type LocationDTO = {
  venueName?: string; addressLine1?: string; addressLine2?: string;
  locality?: string; city?: string; district?: string; state?: string;
  postalCode?: string; countryCode: string; latitude?: number; longitude?: number;
  googlePlaceId?: string; mapsUrl?: string;
};
type UserDTO = Base & { name: string; email: Email; profileAssetId?: Id };
type MembershipDTO = Base & {
  userId: Id; role: 'ADMIN'|'MANAGER'; name: string; email: Email;
  profileAssetId?: Id; relationshipLabel?: string; joinedAt: Instant;
  status: 'ACTIVE'|'REMOVED'|'LEFT';
};
type MeDTO = { user: UserDTO; membership: null | {
  id: Id; weddingId: Id; role: 'ADMIN'|'MANAGER'; weddingTitle: string;
}; platformOperator: boolean };
type Ack = { accepted: true };
type AcceptedWork = { state: 'ACCEPTED'; jobId?: Id };
type ShareLink = { url: string; expiresAt?: Instant; generation: Int };
type RevisionCheck = { expectedRevision: Int };
```

Coordinates must be paired and within geographic bounds. `countryCode` defaults IN. Only supported HTTPS links, approved Maps/YouTube URLs where relevant; do not fetch arbitrary user URLs. Ordinary UserDTO does not expose emailOwnershipProvenAt, passwordHash, authVersion, platform role or session IDs. MeDTO boolean enables internal navigation, never authorization. No raw internal job payloads are returned. Share links must be generated from the configured application origin, not a caller-controlled Host header.

## 6. Complete endpoint contracts

All tables use the access codes in §4.1 and common error behavior in §3.3. Status column is the success status, not an exhaustive list of errors. `—` means no request body. List queries and response types are defined directly below their module table. Paths beginning `/` in this section are relative to `/api/v1`.

### 6.1 Authentication and account management (M02)

```ts
type SignupInput = { name: string; email: Email; password: string };
type LoginInput = { email: Email; password: string };
type ProfilePatch = { name?: string; profileAssetId?: Id | null };
```

| Method | Path | Access | Input | Success / response |
|---|---|---|---|---|
| POST | `/auth/signup` | PUB | SignupInput | 201 MeDTO + cookies |
| POST | `/auth/login` | PUB | LoginInput | 200 MeDTO + cookies |
| POST | `/auth/refresh` | refresh cookie | — | 200 MeDTO + rotated cookies |
| POST | `/auth/logout` | session cookie if present | — | 204 clear cookies and revoke current session if resolvable |
| POST | `/auth/forgot-password` | PUB | `{email}` | 202 Ack |
| POST | `/auth/reset-password/check` | PUB | `{token}` | 204 for a usable link, 404 otherwise. Read-only and rate-limited. |
| POST | `/auth/reset-password` | PUB | `{token,newPassword}` | 204 |
| POST | `/auth/change-password` | U | `{currentPassword,newPassword}` | 204, clears sessions/cookies |
| GET | `/auth/me` | U | — | 200 MeDTO |
| GET | `/users/me` | U | — | 200 UserDTO |
| PATCH | `/users/me` | U | ProfilePatch | 200 UserDTO |
| DELETE | `/users/me` | U | `{currentPassword,confirmation:"DELETE_ACCOUNT"}` | 202 AcceptedWork, clear cookies |

Normalize email and enforce unique index. Duplicate signup returns a generic conflict with sign-in/recovery guidance; rate-limit identity probes. Wrong credentials return generic 401. Forgot-password returns identical 202 with `{data:{accepted:true}}` for known and unknown addresses, with comparable processing behavior; create durable reset email intent only for eligible users. Reset token expiry proposed 15 minutes; consume only on POST, rotate credentials and revoke existing sessions atomically. Change-password requires current password, increments authVersion and requires login again. Email changes deferred. Profile references must point to available USER-owned PROFILE assets. Account deletion checks last Admin invariant, revokes sessions and schedules cleanup; historical wedding contributions are preserved. Do not disclose deletion job internals after access is revoked.

V1 provides current-session sign-out and credential-change revocation. Per-device session management is outside V1. Individual report endpoints provide approved exports. An aggregate wedding-data archive is outside V1.

### 6.2 Wedding workspace and settings (M03, M20)

```ts
type WeddingInput = {
  title: string; couple: {partnerOneName:string; partnerTwoName:string};
  weddingDate?: LocalDate; timezone?: string; location?: LocationDTO;
  tradition?: string; description?: string; estimatedGuestCount?: Int;
};
type WeddingPatch = NullablePatch<WeddingInput, 'weddingDate'|'location'|'tradition'|'description'|'estimatedGuestCount'> & {
  coverAssetId?: Id|null; coupleAssetId?: Id|null;
};
type WeddingSettingsPatch = {
  rsvpDeadlineAt?: Instant|null; defaultAdditionalGuests?: Int;
  customExpenseCategories?: string[]; customVendorCategories?: string[];
  customGuestCategories?: string[];
};
type WeddingDTO = Base & WeddingInput & {
  timezone: string; status:'PLANNING'|'COMPLETED'; completedAt?: Instant;
  retentionUntil?: Instant; coverAssetId?:Id; coupleAssetId?:Id;
  settings: { currency:'INR'; rsvpDeadlineAt?:Instant; defaultAdditionalGuests:Int;
    customExpenseCategories:string[]; customVendorCategories:string[];
    customGuestCategories:string[]; galleryEnabled:boolean; guestUploadsEnabled:boolean;
    bulkEmailEnabled:boolean };
};
type UsageDTO = {
  limits: {maxOrganizers:Int;maxEvents:Int;maxTasks:Int;maxExpenses:Int;maxVendors:Int;
    maxGuests:Int;maxAlbums:Int;maxPhotos:Int;storageBytes:Int;
    dailyWeddingEmails:Int;dailyVendorSearches:Int};
  usage: {reservedMediaBytes:Int;storedMediaBytes:Int;reservedPhotoCount:Int;storedPhotoCount:Int};
};
```

| Method | Path | Access | Input | Success / response |
|---|---|---|---|---|
| POST | `/weddings` | U | WeddingInput | 201 WeddingDTO |
| GET | `/weddings/current` | O | — | 200 WeddingDTO |
| PATCH | `/weddings/current` | O | WeddingPatch | 200 WeddingDTO |
| PATCH | `/weddings/current/settings` | O | WeddingSettingsPatch | 200 WeddingDTO |
| GET | `/weddings/current/usage` | O | — | 200 UsageDTO |
| POST | `/weddings/current/complete` | A | — | 200 WeddingDTO |
| DELETE | `/weddings/current` | A | `{currentPassword,confirmation:"DELETE_WEDDING"}` | 202 AcceptedWork |

Create wedding and first Admin membership atomically; active membership unique-index conflicts map to 409. Default timezone Asia/Kolkata; wedding date optional. Changing wedding date does not shift events or published slug. Timezone changes when timed events exist return 409 `TIMEZONE_REVIEW_REQUIRED` in V1; update schedules explicitly before retry. Settings categories are case-normalized and bounded; renaming/removing a custom category does not rewrite existing record labels. Deadline changes and gallery/guest policy changes serialize with wedding accessVersion. Only an Admin can complete a wedding. Completion is idempotent and retains workspace access; retention configuration is operational, not user-supplied. Deletion first marks lifecycle DELETING, revokes access, queues checkpointed cleanup. No ordinary user-controlled suspension, limits, usage or bulk-email enablement fields.

Pass `{weddingDate: null}` to clear the date. Location fields in `PATCH /weddings/current` merge into the existing location. For example, updating `location.city` preserves the venue and country. Pass `{location: null}` to remove the whole location. A metadata change keeps the published slug. An organizer without a membership receives 404 for a current-workspace read. A held membership or inaccessible wedding receives a generic 403 without workspace details.

### 6.3 Organizers and organizer invitations (M05)

```ts
type OrganizerInviteInput = {email:Email; role:'ADMIN'|'MANAGER'};
type OrganizerInviteDTO = Base & {
  recipientEmail:Email; role:'ADMIN'|'MANAGER';
  status:'PENDING'|'ACCEPTED'|'CANCELLED'|'EXPIRED'; expiresAt:Instant;
  acceptedAt?:Instant; emailStatus?:DeliveryStatus;
};
type OrganizerInvitePreview = {weddingTitle:string; recipientEmail:Email;
  role:'ADMIN'|'MANAGER'; expiresAt:Instant};
type AcceptOrganizerInput = {token:Token; name?:string; newPassword?:string};
```

| Method | Path | Access | Input / query | Success / response |
|---|---|---|---|---|
| GET | `/organizers` | O | `status` default ACTIVE, page, limit | 200 OffsetPage<MembershipDTO> |
| GET | `/organizers/invitations` | A | status, page, limit | 200 OffsetPage<OrganizerInviteDTO> |
| POST | `/organizers/invitations` | A | OrganizerInviteInput | 201 OrganizerInviteDTO, email queued |
| POST | `/organizers/invitations/:invitationId/resend` | A | — | 200 OrganizerInviteDTO, email queued |
| POST | `/organizers/invitations/:invitationId/cancel` | A | — | 200 OrganizerInviteDTO |
| GET | `/public/organizer-invitations/:token` | PUB + token | — | 200 OrganizerInvitePreview |
| POST | `/public/organizer-invitations/preview` | PUB + token | `{token:Token}` | 200 OrganizerInvitePreview |
| POST | `/organizers/invitations/accept` | PUB + token; matching U when proven | AcceptOrganizerInput | 200 MeDTO + cookies when claim/signup |
| PATCH | `/organizers/:membershipId` | A | `{role?,relationshipLabel?:string|null}` | 200 MembershipDTO |
| DELETE | `/organizers/:membershipId` | A | — | 204 |
| POST | `/organizers/leave` | O | `{confirmation:"LEAVE_WEDDING"}` | 204 |

Invite creates single-use 7-day token and durable email intent; only Admin may assign another Admin. Resend rotates token; expired pending invitation must be transitioned or replaced. No guest account path here. Acceptance flow in §4.4: when no account exists require name/newPassword; when account is unproven require newPassword and revoke old sessions; when proven require matching logged-in session and reject newPassword in accept. Signup-through-invite and membership insert consume token atomically. GET preview may show only intended email to valid token holder; no account existence signal. A stale or consumed invite returns 404; concurrent acceptance never creates two memberships. Member role changes and removal serialize on membershipVersion; final Admin cannot be removed/demoted/leave. Admin can remove Managers; removing an Admin other than oneself is deferred for V1 (demote first, subject to last-Admin guard). Unassign unfinished tasks; preserve history. Leave does not delete account. Client clears wedding cache on successful departure/removal.

Browser invitation links carry the credential in a URL fragment. The page uses a same-origin JSON preview and acceptance request so the credential stays out of its HTTP request path. Preview responses disable caching and referrers. Redact the token segment from access logs if exposing the GET compatibility route. The Admin invitation list reports invitation status and the current email delivery outcome independently.

The browser presents account creation and existing-account sign-in separately. A submission with `name` and `newPassword` is registration. If a matching unproven account exists, return `INVITATION_CREDENTIALS_REQUIRED` before any password, session or membership change. The holder may explicitly submit a separate claim with `newPassword` only. A claim needs an existing unproven account. If the account is absent, return `INVITATION_NAME_REQUIRED` so the holder can register. A proven account continues with a matching session and token only. Guest records and RSVP are independent of organizer accounts and membership, even when email addresses match.

### 6.4 Dashboard and calendar (M04, M08)

```ts
type DashboardDTO = {
  wedding:{id:Id;title:string;weddingDate?:LocalDate;timezone:string;status:'PLANNING'|'COMPLETED'};
  events:{total:Int;upcoming:Int}; tasks:{total:Int;completed:Int;pending:Int;inProgress:Int;overdue:Int;completionPercent:number|null};
  expenses:{totalInPaise:Int;currency:'INR'};
  guests:{totalRecords:Int;issued:Int;accepted:Int;declined:Int;pending:Int;confirmedAttendees:Int;responseRate:number|null};
  vendors:{total:Int;confirmed:Int};
  upcomingEvents:Array<{id:Id;name:string;localStartDate:LocalDate;startsAt?:Instant}>;
  overdueTasks:Array<{id:Id;name:string;dueDate:LocalDate}>;
  recentExpenses:Array<{id:Id;name:string;amountInPaise:Int;expenseDate:LocalDate}>;
  asOf:Instant;
};
type CalendarItem = {kind:'EVENT'|'TASK';id:Id;title:string;localStartDate:LocalDate;
  localEndDate?:LocalDate;startsAt?:Instant;endsAt?:Instant;status:string};
```

| Method | Path | Access | Input / query | Success / response |
|---|---|---|---|---|
| GET | `/dashboard` | O | — | 200 DashboardDTO |
| GET | `/calendar` | O | `from` and `to` LocalDate inclusive (max 62 days) | 200 `{items:CalendarItem[],timezone:string}` |

Aggregate from underlying collections; no dashboard collection. `issued` counts current eligible issued non-revoked invitations; response rate = (accepted + declined)/issued × 100, null if zero. Confirmed attendees sum 1+additionalGuests for eligible accepted groups; revoked/draft guests excluded. Count guest records separately from issued invitations. Task percent null if no tasks, otherwise completed/total ×100. Overdue = not completed and dueDate before local today. Expense total = sum actual expenses, not vendor agreed costs. Upcoming excludes draft, completed and cancelled events; use local date/time with event end when present. Calendar includes intersecting dated events and dated tasks; cancelled events may be displayed marked cancelled. Use stable order, cap dashboard preview arrays (5 each); calendar limits bounded by wedding quotas. Dashboard aggregation represents a current read, not a guaranteed cross-collection snapshot; client invalidates after mutations.

### 6.5 Wedding events (M06)

```ts
type EventStatus = 'DRAFT'|'SCHEDULED'|'COMPLETED'|'CANCELLED';
type EventVisibility = 'ORGANIZERS_ONLY'|'INVITED_GUESTS'|'PUBLISHED_WEBSITE';
type EventInput = {name:string;description?:string;status?:EventStatus;
  visibility?:EventVisibility;localStartDate?:LocalDate;localEndDate?:LocalDate;
  startsAt?:Instant;endsAt?:Instant;location?:LocationDTO;dressCode?:string;
  coverAssetId?:Id;coordinatorMembershipId?:Id};
type EventDTO = Revisioned & EventInput & {status:EventStatus;visibility:EventVisibility};
```

| Method | Path | Access | Input / query | Success / response |
|---|---|---|---|---|
| GET | `/events` | O | status, visibility, from, to, q, page, limit | 200 OffsetPage<EventDTO> |
| POST | `/events` | O | EventInput | 201 EventDTO |
| GET | `/events/:eventId` | O | — | 200 EventDTO |
| PATCH | `/events/:eventId` | O | NullablePatch<EventInput, 'description'\|'localStartDate'\|'localEndDate'\|'startsAt'\|'endsAt'\|'location'\|'dressCode'\|'coverAssetId'\|'coordinatorMembershipId'> + RevisionCheck + optional `confirmGuestImpact` | 200 EventDTO |
| GET | `/events/:eventId/dependencies` | O | — | 200 `{tasks:Int,expenses:Int,vendors:Int,guests:Int,albums:Int,livestreams:Int}` |
| DELETE | `/events/:eventId` | O | expectedRevision, optional `detach=true` | 204 |

Default DRAFT/ORGANIZERS_ONLY. Scheduled requires localStartDate; times must agree with date/timezone, end not before start. Overlaps allowed. All IDs verified tenant-local, coordinator active membership; cover asset AVAILABLE EVENT_COVER. Default sort date/time ascending, undated drafts last. Publishing eligibility excludes draft/cancelled/organizer-only. Changes affecting issued guests require explicit confirmation; if no valid invited events remain, require revocation/resolution before destructive change. Prefer cancellation of already invited events; preserve historical financial records and RSVP. Hard-delete detaches references transactionally within bounded quotas and cleans orphan stream/cover; if safe detachment cannot be completed return conflict. `detach=true` is explicit consent, not permission to delete associated expenses. Policy updates serialize with accessVersion. No arbitrary event-to-guest membership changes through this endpoint.

### 6.6 Tasks and checklist templates (M07)

```ts
type TaskStatus = 'PENDING'|'IN_PROGRESS'|'COMPLETED';
type Priority = 'LOW'|'MEDIUM'|'HIGH';
type TaskInput = {title:string;description?:string;eventId?:Id;assignedMembershipId?:Id;
  priority?:Priority;status?:TaskStatus;dueDate?:LocalDate};
type TaskDTO = Revisioned & TaskInput & {priority:Priority;status:TaskStatus;completedAt?:Instant;overdue:boolean;checklistTemplateKey?:string};
type ChecklistDTO = {key:string;name:string;items:Array<{key:string;title:string;description?:string;priority:Priority}>};
```

| Method | Path | Access | Input / query | Success / response |
|---|---|---|---|---|
| GET | `/tasks` | O | status, priority, eventId, assignedMembershipId, mine, overdue, q, page, limit | 200 OffsetPage<TaskDTO> |
| POST | `/tasks` | O | TaskInput | 201 TaskDTO |
| GET | `/tasks/:taskId` | O | — | 200 TaskDTO |
| PATCH | `/tasks/:taskId` | O | NullablePatch<TaskInput, 'description'\|'eventId'\|'assignedMembershipId'\|'dueDate'> + RevisionCheck | 200 TaskDTO |
| DELETE | `/tasks/:taskId` | O | expectedRevision | 204 |
| GET | `/checklist-templates` | O | — | 200 ChecklistDTO[] |
| POST | `/checklist-templates/:templateKey/apply` | O | `{itemKeys:string[],eventId?:Id}` + Idempotency-Key | 200 `{created:TaskDTO[],existing:TaskDTO[]}` |

Default PENDING/MEDIUM, assignedMembershipId optional and active in tenant. Marking COMPLETED sets completedAt; reopening clears it. List order due date ascending (undated last), then id. Board moves use PATCH status, not a new board collection. `mine=true` resolves caller membership and cannot combine contradictory assignee. Template items are code constants and selected explicitly. Repeated application must not generate duplicate tasks: use deterministic per-wedding template-item/event identity and transactional insert/upsert. Store the approved `checklistItemKey` and deterministic `checklistDedupKey` on template-created tasks. Return the existing task for the same wedding, template item and event. A deleted task can be created again. Idempotency-Key is used for request correlation; dedupe is item-level, not a permanent generic request-response replay store. No extra queue or collection for templates.

### 6.7 Expenses (M09)

```ts
type PaymentMethod = 'CASH'|'UPI'|'CARD'|'BANK_TRANSFER'|'CHEQUE'|'OTHER';
type ExpenseInput = {title:string;amountInPaise:Int;category:string;expenseDate:LocalDate;
  eventId?:Id;vendorId?:Id;paidByMembershipId?:Id;paidByLabel?:string;
  paymentMethod?:PaymentMethod;notes?:string;receiptAssetId?:Id};
type ExpenseDTO = Revisioned & ExpenseInput & {currency:'INR';eventLabelSnapshot?:string;vendorLabelSnapshot?:string};
type ExpenseSummary = {currency:'INR';totalInPaise:Int;
  byCategory:Array<{category:string;amountInPaise:Int}>;
  byEvent:Array<{eventId?:Id;label:string;amountInPaise:Int}>;
  byVendor:Array<{vendorId?:Id;label:string;amountInPaise:Int}>};
```

| Method | Path | Access | Input / query | Success / response |
|---|---|---|---|---|
| GET | `/expenses` | O | category, eventId, vendorId, from, to, paymentMethod, q, page, limit | 200 OffsetPage<ExpenseDTO> |
| POST | `/expenses` | O | ExpenseInput | 201 ExpenseDTO |
| GET | `/expenses/summary` | O | category, eventId, vendorId, from, to, paymentMethod, q | 200 ExpenseSummary |
| GET | `/expenses/:expenseId` | O | — | 200 ExpenseDTO |
| PATCH | `/expenses/:expenseId` | O | NullablePatch<ExpenseInput, 'eventId'\|'vendorId'\|'paidByMembershipId'\|'paidByLabel'\|'paymentMethod'\|'notes'\|'receiptAssetId'> + RevisionCheck | 200 ExpenseDTO |
| DELETE | `/expenses/:expenseId` | O | expectedRevision | 204 |

`amountInPaise` positive safe integer; currency implicitly INR. Example ₹12,345.67 = 1234567 paise. `expenseDate` is local date, not an instant. Category must be built-in or custom; historical labels remain usable. Validate receipt purpose/ownership/status. PaidBy may be an organizer reference or label for an external payer. On unlink/delete event/vendor preserve snapshot names and all actual expenditure. Summary applies all expense list filters, excluding pagination and sorting. Receipt files initially accept validated JPEG, PNG and WebP images. No budgets, allocations, schedules, payment transactions or vendor agreed-cost inclusion. Sort expenseDate DESC then id DESC.

### 6.8 Vendors and discovery (M10, M11)

```ts
type VendorStatus = 'SHORTLISTED'|'CONTACTED'|'CONFIRMED'|'COMPLETED'|'CANCELLED';
type VendorInput = {businessName:string;category:string;contactPerson?:string;phone?:string;
  email?:Email;location?:LocationDTO;websiteUrl?:string;socialUrl?:string;
  eventIds?:Id[];agreedCostInPaise?:Int;status?:VendorStatus;notes?:string;googlePlaceId?:string};
type VendorDTO = Revisioned & VendorInput & {eventIds:Id[];status:VendorStatus;currency:'INR';source:'MANUAL'|'GOOGLE_PLACES'};
type PlaceSearchInput = {category:string;keyword?:string;location?:LocationDTO;eventId?:Id;radiusMeters?:Int};
type PlaceResult = {placeId:string;name:string;address?:string;latitude?:number;longitude?:number;
  rating?:number;reviewCount?:Int;phone?:string;websiteUrl?:string;mapsUrl?:string;attributions?:string[];
  attributionLinks?:{provider:string;url:string}[]};
```

| Method | Path | Access | Input / query | Success / response |
|---|---|---|---|---|
| GET | `/vendors` | O | category, status, eventId, q, page, limit | 200 OffsetPage<VendorDTO> |
| POST | `/vendors` | O | VendorInput | 201 VendorDTO |
| GET | `/vendors/:vendorId` | O | — | 200 VendorDTO |
| PATCH | `/vendors/:vendorId` | O | NullablePatch<VendorInput, 'contactPerson'\|'phone'\|'email'\|'location'\|'websiteUrl'\|'socialUrl'\|'agreedCostInPaise'\|'notes'> + RevisionCheck | 200 VendorDTO |
| DELETE | `/vendors/:vendorId` | O | expectedRevision | 204 |
| POST | `/vendors/discovery/search` | O | PlaceSearchInput | 200 `{results:PlaceResult[],attribution:string,provider:"GOOGLE_PLACES"}` |

Default SHORTLISTED, eventIds=[], derive source from permitted Place ID on creation. Agreed cost is informational; zero allowed, not added to expenses. Contact phone/email/WhatsApp actions are external links built by UI. Search defaults to wedding location, explicit location overrides it, eventId selects authorized event venue; location and eventId cannot be combined. If no usable coordinates or city, return 422 with location-required guidance. Radius proposed 1–50,000 m default 10,000. Use Nearby Search when supported category + coordinates exist, otherwise Text Search with appropriate location bias/restriction; do not promise exact-radius results for text fallback. Return one bounded provider result page (max 20 V1); no provider result database cache. Field masks, timeout, quotas, attribution and compliant Place ID storage required. User-supplied vendor details are retained; do not copy restricted provider content into managed records. Manual vendor management remains available if Google fails. No map widget, booking or payment. Delete vendor preserves expense snapshots.

### 6.9 Guests and CSV import (M12)

```ts
type FamilySide = 'PARTNER_ONE'|'PARTNER_TWO'|'MUTUAL'|'UNSPECIFIED';
type RSVPStatus = 'PENDING'|'ACCEPTED'|'DECLINED';
type RSVPDTO = {status:RSVPStatus;additionalGuests:Int;message?:string;respondedAt?:Instant;source?:'GUEST'|'ORGANIZER'};
type GuestInput = {name:string;email?:Email;phone?:string;category?:string;familySide?:FamilySide;
  invitedEventIds?:Id[];maxAdditionalGuests?:Int;notes?:string;invitationMessage?:string};
type GuestDTO = Revisioned & GuestInput & {familySide:FamilySide;invitedEventIds:Id[];maxAdditionalGuests:Int;
  invitationState:'DRAFT'|'ISSUED'|'REVOKED';hasActiveInvitation:boolean;
  latestInvitationEmail?:DeliveryStatus;rsvp:RSVPDTO;confirmedAttendees:Int;remindersOptedOut:boolean};
type GuestMatch = Pick<GuestDTO,'id'|'name'|'email'|'phone'|'category'|'familySide'> &
  {matchedBy:Array<'name'|'email'|'phone'>};
type GuestStats = DashboardDTO['guests'] & {byEvent:Array<{eventId:Id;issued:Int;confirmedAttendees:Int}>};
type ImportRow = GuestInput & {rowNumber:Int};
type ImportIssue = {rowNumber:Int;field?:string;code:string;message:string};
```

| Method | Path | Access | Input / query | Success / response |
|---|---|---|---|---|
| GET | `/guests` | O | q, category, familySide, eventId, invitationState, rsvpStatus, page, limit | 200 OffsetPage<GuestDTO> |
| POST | `/guests` | O | GuestInput | 201 GuestDTO |
| POST | `/guests/duplicates` | O | name, optional email and phone | 200 GuestMatch[], up to 10 |
| GET | `/guests/stats` | O | — | 200 GuestStats |
| GET | `/guests/:guestId` | O | — | 200 GuestDTO |
| PATCH | `/guests/:guestId` | O | NullablePatch<GuestInput, 'email'\|'phone'\|'category'\|'notes'\|'invitationMessage'> + RevisionCheck + optional `confirmEventChange` | 200 GuestDTO |
| DELETE | `/guests/:guestId` | O | expectedRevision | 204 |
| GET | `/guests/import/template` | O | — | 200 text/csv attachment |
| POST | `/guests/import/preview` | O | raw UTF-8 text/csv | 200 `{validRows:ImportRow[],errors:ImportIssue[],duplicates:ImportIssue[]}` |
| POST | `/guests/import` | O | `{rows:ImportRow[],allowPossibleDuplicates:boolean}` | 201 `{created:GuestDTO[],errors:ImportIssue[]}`; 200 if all rejected |

Guest = one recipient group, not a record per family member. Email and phone optional, not unique. Default familySide UNSPECIFIED, eventIds=[], allowance from wedding settings. Draft guest can exist without events. One RSVP embedded in each guest. Do not accept direct `rsvp`, invitationState or generation edits in normal PATCH. Lowering allowance below current accepted response returns conflict; organizer must update RSVP first. Changing event list after accepted RSVP requires confirmation and retains one shared headcount. Deleting revokes access and cancels unsent delivery intents, removes current attendance. Sort createdAt DESC/id DESC. `confirmedAttendees` is derived, not stored; use 0 for draft/revoked or non-accepted. Event stats exclude cancelled events and count accepted group for each eligible invited event; never sum event headcounts to calculate unique total attendance.

CSV proposal: max 1 MB preview and 1,000 rows within wedding quota; commit max 100 rows per request to keep execution bounded. Header `name,email,phone,category,familySide,maxAdditionalGuests,notes`; event assignment optional later through guest edit. Preview parses quoted commas/newlines and BOM, validates rows, identifies duplicates against current data and within file; no writes. Commit accepts only validated DTO rows (not trusted preview), rechecks duplicates/quota, explicitly allows possible duplicates, returns row-level outcomes. Bounded transaction per chunk protects capacity. On ambiguous commit response, refetch guest list/re-preview before repeating; a generic import session or exactly-once replay store is deliberately not part of V1. Never execute spreadsheet formulas; exports neutralize dangerous cells. No automatic merging.

Manual Add Guest checks possible matches by normalized name, email, or phone within the current wedding. The read-only preview returns a bounded set of matches with their matching fields. Creating a separate record remains valid, including when recipients share contact details. Invitations, RSVP, and delivery histories use the guest ID. The roster includes the latest invitation email outcome independently of link availability and RSVP.

### 6.10 Digital invitations and guest RSVP (M13, M14)

```ts
type InvitationDTO = {guestId:Id;status:'ISSUED'|'REVOKED';generation:Int;
  issuedAt:Instant;expiresAt?:Instant;revokedAt?:Instant;latestEmailStatus?:DeliveryStatus};
type PublicEvent = {id:Id;name:string;description?:string;localStartDate:LocalDate;
  localEndDate?:LocalDate;startsAt?:Instant;endsAt?:Instant;location?:LocationDTO;
  dressCode?:string;status:'SCHEDULED'|'COMPLETED'};
type GuestInvitationView = {
  recipientName:string;couple:{partnerOneName:string;partnerTwoName:string};
  weddingTitle:string;weddingDate?:LocalDate;timezone:string;events:PublicEvent[];
  website?:{slug:string;url:string};invitationMessage?:string;livestreams:PublicLivestream[];
  rsvp:GuestRSVPView;maxAdditionalGuests:Int;
  rsvpDeadlineAt?:Instant;canRespond:boolean;remindersOptedOut:boolean;
};
type GuestRSVPView = {status:RSVPStatus;additionalGuests:Int;message?:string;
  confirmedAttendees:Int;respondedAt?:Instant;revision:Int};
type GuestRSVPInput = {status:'ACCEPTED'|'DECLINED';additionalGuests:Int;message?:string;expectedRevision:Int};
type OrganizerRSVPInput = Omit<GuestRSVPInput,'status'> & {status:RSVPStatus};
```

| Method | Path | Access | Input | Success / response |
|---|---|---|---|---|
| POST | `/invitations/issue-batch` | O | `{guestIds:Id[]}` (max 100 per request) | 200 `{items:Array<{guestId:Id,status:"ISSUED"|"SKIPPED",code?:string}>}` |
| GET | `/guests/:guestId/invitation` | O | — | 200 InvitationDTO or null |
| POST | `/guests/:guestId/invitation` | O | — | 201 InvitationDTO (200 if already issued) |
| GET | `/guests/:guestId/invitation/preview` | O | — | 200 GuestInvitationView, draft-safe |
| POST | `/guests/:guestId/invitation/share` | O | — | 200 ShareLink |
| POST | `/guests/:guestId/invitation/rotate` | O | — | 200 InvitationDTO |
| POST | `/guests/:guestId/invitation/revoke` | O | — | 200 InvitationDTO |
| PUT | `/guests/:guestId/rsvp` | O | OrganizerRSVPInput | 200 GuestDTO |
| GET | `/public/invitations/:token` | I | — | 200 GuestInvitationView |
| PUT | `/public/invitations/:token/rsvp` | I | GuestRSVPInput | 200 GuestRSVPView |
| POST | `/public/invitations/:token/opt-out-reminders` | I | — | 204 |

Issuance requires at least one eligible scheduled or completed guest-visible event in the wedding and in the guest’s assigned event IDs. An `INVITED_GUESTS` event is eligible even when the wedding website has never been published. Do not automatically email when generating a link; use email campaign endpoint (§6.14), including for a single recipient or resend. `POST /invitation` is idempotent for currently issued credentials; a revoked credential is reissued with a fresh token only through an explicit rotate action. An initial token is generated from secure random bytes; share returns a configured `/invite/{token}` URL, which the UI can encode as QR or manually share via WhatsApp. Share is POST to keep sensitive responses out of normal cache/link prefetch. Preview exposes no reusable token and is available before issue. Email content uses wedding title, recipient, eligible event details and optional plain-text invitationMessage (max 2,000 characters). `guests.invitationMessage` is the approved optional persisted message. Batch issue validates all requested IDs are tenant-local, then issues eligible draft credentials in bounded transactions; existing issued links are reused, revoked or invalid guests are skipped with safe reasons. No email is sent by issuance; retries do not rotate active links. The UI can issue all selected draft invitations in chunks before creating a campaign. Regeneration and resend preserve existing RSVP; revocation excludes group from current attendance. Expiry does not erase history.

RSVP PUT replaces the current response; it never increments attendance. `ACCEPTED` permits 0..maxAdditionalGuests. `DECLINED` or organizer `PENDING` requires 0. Guest cannot set PENDING or edit another invite. Organizer can override after deadline; guest cannot. Guest reply checks issued state, credential generation, wedding policy and revision atomically as described in DDSD §8.3. Retry of the identical accepted result after ambiguous network outcome should refetch; if the stored response equals the desired state, treat it as success without another mutation or email. Concurrent different edits return 409. RSVP confirmation is displayed on the guest page. Email confirmations are deferred from Milestone 3. Reminder opt-out is idempotent and prevents future optional reminder sends. Existing accepted email cannot be recalled. Do not show recipient email, phone, private notes, source actor or other guest records in guest DTOs.

The browser shares `/invite#token=…`. It sends the credential in same-origin POST bodies to `/public/invitations/preview`, `/public/invitations/respond`, and `/public/invitations/opt-out`. These route names are relative to `/api/v1`. The token-path endpoints remain available for direct clients and require path redaction in access logs. Responses are private and disable caching and referrers.

Example guest response:

```http
PUT /api/v1/public/invitations/{token}/rsvp
Content-Type: application/json
```
```json
{"status":"ACCEPTED","additionalGuests":3,"expectedRevision":4,"message":"Looking forward to celebrating!"}
```
```json
{"data":{"status":"ACCEPTED","additionalGuests":3,"confirmedAttendees":4,"revision":5,"respondedAt":"2026-11-25T12:00:00.000Z","message":"Looking forward to celebrating!"}}
```

```mermaid
sequenceDiagram
    participant O as Organizer
    participant A as Next.js API
    participant D as MongoDB
    participant G as Guest browser
    O->>A: Issue invitation and request share link
    A->>D: Persist credential and guest generation
    A-->>O: Shareable link
    G->>A: GET personalized invitation
    A-->>G: Scoped event and RSVP DTO
    G->>A: PUT RSVP with expectedRevision
    A->>D: Validate generation, policy and atomic replacement
    A-->>G: Updated response and headcount
    O->>A: GET dashboard / guest stats
    A-->>O: Derived attendance
```

### 6.11 Wedding website and themes (M15)

```ts
type Theme = 'ROYAL_TRADITIONAL'|'FLORAL_ROMANCE'|'MODERN_MINIMAL';
type WebsiteVisibility = 'PUBLIC'|'INVITATION_ONLY';
type Sections = {countdown:boolean;events:boolean;introduction:boolean;rsvp:boolean;
  gallery:boolean;livestream:boolean;contact:boolean};
type WebsiteCustomization = {primaryColor?:string;fontKey?:string;heroAssetId?:Id;
  welcomeMessage?:string;coupleIntroduction?:string;sections:Sections;
  publicContact?:{name?:string;phone?:string;email?:Email}};
type WebsiteInput = {slug?:string;theme?:Theme;visibility?:WebsiteVisibility;
  customization?:Partial<WebsiteCustomization>};
type WebsitePatch = Omit<WebsiteInput, 'customization'> & {
  customization?: NullablePatch<WebsiteCustomization, 'primaryColor'|'fontKey'|'heroAssetId'|'welcomeMessage'|'coupleIntroduction'|'publicContact'>;
};
type WebsiteDTO = Revisioned & {slug:string;theme:Theme;visibility:WebsiteVisibility;
  status:'DRAFT'|'PUBLISHED'|'UNPUBLISHED';customization:WebsiteCustomization;publishedAt?:Instant};
type ThemeDTO = {key:Theme;name:string;description:string;previewUrl:string;allowedFontKeys:string[]};
type PublicWebsiteDTO = {slug:string;theme:Theme;weddingTitle:string;couple:{partnerOneName:string;partnerTwoName:string};
  weddingDate?:LocalDate;timezone:string;primaryColor?:string;fontKey?:string;heroUrl?:string;
  welcomeMessage?:string;coupleIntroduction?:string;sections:Sections;events:PublicEvent[];
  livestreams:PublicLivestream[];contact?:{name?:string;phone?:string;email?:Email};
  rsvpAvailable:boolean;galleryAvailable:boolean};
```

| Method | Path | Access | Input | Success / response |
|---|---|---|---|---|
| GET | `/website-themes` | PUB | — | 200 ThemeDTO[] |
| GET | `/websites/current` | O | — | 200 WebsiteDTO or null |
| POST | `/websites` | O | WebsiteInput | 201 WebsiteDTO |
| PATCH | `/websites/current` | O | WebsitePatch + RevisionCheck | 200 WebsiteDTO |
| GET | `/websites/current/preview` | O | — | 200 PublicWebsiteDTO preview |
| GET | `/websites/current/cover` | O | — | 200 current authorized image |
| POST | `/websites/current/cover` | O | `expectedRevision` query; JPEG, PNG or WebP bytes (max 3 MiB) | 200 updated WebsiteDTO |
| POST | `/websites/current/publish` | O | RevisionCheck | 200 WebsiteDTO |
| POST | `/websites/current/unpublish` | O | RevisionCheck | 200 WebsiteDTO |
| GET | `/public/websites/:slug` | W (public only on this path) | — | 200 PublicWebsiteDTO |
| GET | `/public/websites/:slug/cover` | W (public only on this path) | — | 200 current authorized image |
| GET | `/public/invitations/:token/website` | I | — | 200 PublicWebsiteDTO |
| POST | `/public/invitations/website` | I | `{token:string}` | 200 PublicWebsiteDTO |
| POST | `/public/invitations/website/cover` | I | `{token:string}` | 200 current authorized image |

One website per wedding; default invitation-only and a predefined theme. Slug generated from couple names + date if present, normalized with unique index and bounded collision retries (`-2`, `-3`). Explicit custom slug collision returns 409. Keep slug stable after publication (V1 does not allow editing a previously published slug). Colors limited to valid hex, fonts from allowlist, no arbitrary CSS/HTML/iframe or uploaded templates. Draft preview is organizer-only. Publishing validates configured assets and visibility; explicit save on a published website updates current configuration (no separate revision history). Public response must include only published and guest-eligible data. On public route, `PUBLISHED_WEBSITE` events only; on invitation route, same wedding and invited event IDs plus otherwise public data where appropriate, never organizer-only events. Unpublished/unauthorized website returns 404; public site does not reveal private site existence. Contact details appear only if explicitly entered and section enabled. Gallery and RSVP buttons must not embed shared gallery token or personal invitation in public markup. Guest gallery access uses the separate shared link or QR. Website and invitation payloads do not carry that credential. Theme previews are static assets. Public wedding page path is `/w/:slug`; invitation-scoped website view is reachable from invitation UI without requiring a second login.

### 6.12 Albums, gallery credentials and unified media (M16, M20)

```ts
type AlbumInput = {name:string;description?:string;eventId?:Id;guestVisible?:boolean;guestUploadsEnabled?:boolean};
type AlbumDTO = Revisioned & AlbumInput & {guestVisible:boolean;guestUploadsEnabled:boolean;
  coverAssetId?:Id;lifecycle:'ACTIVE'|'DELETING';photoCount:Int};
type MediaPurpose = 'GALLERY_PHOTO'|'WEDDING_COVER'|'COUPLE_PHOTO'|'EVENT_COVER'|'WEBSITE_HERO'|'RECEIPT'|'PROFILE';
type MediaStatus = 'UPLOADING'|'PROCESSING'|'AVAILABLE'|'FAILED'|'DELETING';
type MediaDTO = Revisioned & {purpose:MediaPurpose;albumId?:Id;source:'ORGANIZER'|'GUEST';
  status:MediaStatus;originalFilename?:string;bytes?:Int;contentType?:string;width?:Int;height?:Int;
  availableAt?:Instant;failureCode?:string;thumbnailUrl?:string;thumbnailExpiresAt?:Instant};
type UploadItem = {purpose:MediaPurpose;albumId?:Id;filename:string;contentType:string;sizeBytes:Int};
type UploadGrant = {assetId:Id;generation:Int;method:'PUT';uploadUrl:string;
  requiredHeaders:Record<string,string>;expiresAt:Instant};
type UploadResult = {items:Array<{index:Int;grant?:UploadGrant;error?:{code:string;message:string}}>};
type FinalizeInput = {generation:Int};
type DownloadGrant = {url:string;expiresAt:Instant;filename:string;contentType:string};
type GallerySettings = {galleryEnabled:boolean;guestUploadsEnabled:boolean;linkStatus:'NONE'|'ACTIVE'|'REVOKED'};
type PublicAlbum = {id:Id;name:string;description?:string;photoCount:Int;
  coverUrl?:string;coverExpiresAt?:Instant;canUpload:boolean};
type PublicPhoto = {id:Id;thumbnailUrl:string;thumbnailExpiresAt:Instant;
  width?:Int;height?:Int;availableAt:Instant};
type PublicGallery = {weddingTitle:string;couple:{partnerOneName:string;partnerTwoName:string};albums:PublicAlbum[];canUpload:boolean};
```

#### Organizer album and gallery controls

| Method | Path | Access | Input / query | Success / response |
|---|---|---|---|---|
| GET | `/albums` | O | eventId, page, limit | 200 OffsetPage<AlbumDTO> |
| POST | `/albums` | O | AlbumInput | 201 AlbumDTO |
| GET | `/albums/:albumId` | O | — | 200 AlbumDTO |
| PATCH | `/albums/:albumId` | O | NullablePatch<AlbumInput, 'description'\|'eventId'> + `{coverAssetId?:Id|null}` + RevisionCheck | 200 AlbumDTO |
| DELETE | `/albums/:albumId` | O | expectedRevision | 202 AcceptedWork |
| GET | `/albums/:albumId/photos` | O | cursor, limit, optional status | 200 CursorPage<MediaDTO> |
| GET | `/gallery/settings` | O | — | 200 GallerySettings |
| PATCH | `/gallery/settings` | O | `{galleryEnabled?,guestUploadsEnabled?}` | 200 GallerySettings |
| POST | `/gallery/link` | O | — | 201 ShareLink or 200 existing ShareLink |
| POST | `/gallery/link/rotate` | O | — | 200 ShareLink |
| POST | `/gallery/link/revoke` | O | — | 204 |

Albums default guestVisible=false and guestUploadsEnabled=false. Both wedding-level and album-level upload permission must be enabled. Album cover must be an AVAILABLE photo in same album. Gallery settings disable access even when credential is valid. Shared link generation does not automatically make every album visible. A revoked shared credential requires explicit rotation to re-enable it; an old QR cannot be reused. Organizer UI generates QR from shared `/gallery/{token}` link; no server-side QR collection. Album deletion marks DELETING immediately and queues cleanup, preventing new uploads or downloads.

#### Organizer and user media endpoints

| Method | Path | Access | Input / query | Success / response |
|---|---|---|---|---|
| POST | `/media/uploads` | O | `{items:UploadItem[]}` (wedding purposes only) | 201 UploadResult (200 if none authorized) |
| POST | `/users/me/media/uploads` | U | `{items:UploadItem[]}` (PROFILE only, one item) | 201 UploadResult |
| GET | `/media/:assetId` | O | — | 200 MediaDTO |
| POST | `/media/:assetId/finalize` | O | FinalizeInput | 202 MediaDTO or 200 already AVAILABLE |
| POST | `/media/:assetId/download` | O | `{variant?:"original"|"thumbnail"}` | 200 DownloadGrant |
| DELETE | `/media/:assetId` | O | expectedRevision | 202 AcceptedWork |
| GET | `/users/me/media/:assetId` | U | — | 200 MediaDTO |
| POST | `/users/me/media/:assetId/finalize` | U | FinalizeInput | 202 MediaDTO or 200 AVAILABLE |
| POST | `/users/me/media/:assetId/download` | U | `{variant?:"original"|"thumbnail"}` | 200 DownloadGrant |
| DELETE | `/users/me/media/:assetId` | U | expectedRevision | 202 AcceptedWork |

For gallery photos, list is album-specific and defaults to AVAILABLE; organizer may inspect processing/failed records with status filter. Non-gallery assets accessed through authorized resource references or asset ID. Profile photos owned by another user are not served through `/users/me/media`; organizer list may expose short-lived profile preview URLs only via membership-scoped projection if required. User-owned assets do not consume wedding quota; apply small separate limits. DELETE blocks new grants, detaches associated references as appropriate and schedules cleanup. Thumbnail URL is optional (processing/failed assets have none); do not include R2 keys in DTOs. If asset deletion conflicts with current reference requiring resolution return 409. Upload grants are not file records that can be assigned to an event/receipt until AVAILABLE.

#### Guest gallery and photo endpoints

| Method | Path | Access | Input / query | Success / response |
|---|---|---|---|---|
| GET | `/public/galleries/:token` | G | — | 200 PublicGallery |
| GET | `/public/galleries/:token/albums/:albumId/photos` | G | cursor, limit | 200 CursorPage<PublicPhoto> |
| GET | `/public/galleries/:token/albums/:albumId/cover` | G | — | 307 to a fresh signed cover URL |
| POST | `/public/galleries/:token/albums/:albumId/uploads` | G + upload permission | `{items:Array<{filename,contentType,sizeBytes}>}` | 201 UploadResult (200 if none authorized) |
| POST | `/public/galleries/:token/uploads/:assetId/finalize` | G + upload permission | FinalizeInput | 202 `{id,status}` or 200 AVAILABLE |
| GET | `/public/galleries/:token/uploads/:assetId` | G + matching upload scope | — | 200 `{id,status,failureCode?}` |
| POST | `/public/galleries/:token/photos/:assetId/download` | G | — | 200 DownloadGrant |
| GET | `/public/galleries/:token/photos/:assetId/thumbnail` | G | — | 307 to a fresh signed thumbnail URL |
| POST | `/public/galleries/:token/photos/:assetId/report` | G | `{category,description,contactEmail?}` | 202 Ack |

Guest upload purpose/album scope derived server-side; no arbitrary object keys, user ownership or other media purposes. Only active guest-visible albums and AVAILABLE photos visible in normal guest listing. Pending upload status/finalization requires the asset be a guest upload in this wedding, current gallery generation, and a guest-visible authorized album. Since the shared link is not individual identity, holders of the same link may share access to an upload ID; no claim of individual uploader isolation. If needed, add a separate per-upload completion credential in future. Guests cannot edit/delete photos or read internal metadata. Reports create minimal abuse report (not a manual moderation queue). Validated images auto-publish; technical validation is mandatory.

#### Direct upload protocol (normative)

1. Initiate: validate MIME allowlist (JPEG/PNG/WebP initially), filename, declared bytes (proposed 15 MB max), max 20 items per batch, ownership, gallery policy and quota. Allocate unique asset ID, staging key and upload generation, atomically reserve bytes + thumbnail allowance + photo slot. Return per-item grants/errors, short-lived PUT URLs and exact required headers; no raw R2 credentials.
2. Browser requests a grant when the file has a transfer slot, then performs direct PUT to `uploadUrl` using returned headers and raw file body, no application auth cookies. R2 CORS allows only configured frontend origins and required methods/headers. The declared file size is not a reliable enforcement mechanism at storage upload time; verify actual size and bounded reads afterward.
3. Finalize: authorize again, verify upload generation, check actual stored size/object, persist a unique media processing job, and return 202. Duplicate finalize returns current status; if upload not present yet return 409 `UPLOAD_NOT_FOUND` and allow safe retry. Expired grant requires a new upload, not acceptance of stale data.
4. Processor validates signatures, decodes with Sharp and bounds pixel count, dimensions, memory/time, strips unnecessary metadata, writes immutable final variants. Never publish the mutable staging key. Recheck wedding/album/gallery generation and quotas before atomic AVAILABLE transition and counter reconciliation. If validation fails, return stable failure code in polling response and release reserved resources via cleanup.
5. Poll media status with bounded intervals; stop on AVAILABLE, FAILED or deletion. Guest response exposes only safe status. Attach assets through corresponding module PATCH after AVAILABLE. For private download, fresh authorization mints a short-lived signed GET (proposed 2–5 minutes); revoked link prevents new grants, not already issued URLs until expiry.
6. Expired/failed uploads and unused keys are removed by bounded cleanup. Preserve keys from interrupted processing attempts until their storage writes have had time to settle. Late staging uploads require a lifecycle safety margin. Original bytes and thumbnails count toward storage. Public website asset delivery uses separate explicitly authorized projection/short-lived URL; no public bucket exposing receipts/private galleries. Receipt PDFs and HEIC are not guaranteed in V1; image formats first, add safe support only after validation tests.

```mermaid
sequenceDiagram
    participant B as Browser
    participant A as Next.js API
    participant D as MongoDB
    participant R as R2
    B->>A: POST upload authorization
    A->>D: Reserve quota and create asset
    A-->>B: 201 signed PUT grant
    B->>R: PUT image bytes directly
    B->>A: POST finalize with generation
    A->>D: Persist processing intent
    A-->>B: 202 PROCESSING
    A->>R: Validate bytes, write immutable variants
    A->>D: AVAILABLE and quota reconciliation
    B->>A: GET asset status
    A-->>B: 200 AVAILABLE
```

### 6.13 Livestreams (M17)

```ts
type LivestreamInput = {eventId:Id;title:string;description?:string;youtubeUrl:string;
  mode?:'LIVE'|'RECORDING';scheduledAt?:Instant;enabled?:boolean;
  visibility?:'INVITED_GUESTS'|'PUBLISHED_WEBSITE'};
type LivestreamDTO = Revisioned & Omit<LivestreamInput,'youtubeUrl'> & {
  youtubeVideoId:string;mode:'LIVE'|'RECORDING';enabled:boolean;visibility:'INVITED_GUESTS'|'PUBLISHED_WEBSITE'};
type PublicLivestream = {eventId:Id;title:string;description?:string;mode:'LIVE'|'RECORDING';
  scheduledAt?:Instant;watchUrl:string;embedUrl:string};
```

| Method | Path | Access | Input / query | Success / response |
|---|---|---|---|---|
| GET | `/livestreams` | O | eventId, page, limit | 200 OffsetPage<LivestreamDTO> |
| POST | `/livestreams` | O | LivestreamInput | 201 LivestreamDTO |
| GET | `/livestreams/:livestreamId` | O | — | 200 LivestreamDTO |
| PATCH | `/livestreams/:livestreamId` | O | NullablePatch<Omit<LivestreamInput,'eventId'>, 'description'\|'scheduledAt'> + RevisionCheck | 200 LivestreamDTO |
| DELETE | `/livestreams/:livestreamId` | O | expectedRevision | 204 |

One livestream per event; duplicate returns 409. Parse supported YouTube URLs into video IDs; reject arbitrary iframe HTML, URL hosts and malformed video IDs. Derive watch/embed links; no backend proxy or downloading YouTube content. Visibility cannot exceed event visibility, disabled by default. Public website projection includes only enabled streams for events visible on that page. Invitation response includes enabled streams for invited events via `GuestInvitationView.livestreams`, including when no website is published. No promise that the underlying YouTube video is private or playable; provide external fallback link. Replacing URL with recording updates same config.

### 6.14 Email campaigns and delivery status (M13, M18)

```ts
type DeliveryStatus = 'PENDING'|'SENDING'|'ACCEPTED'|'DELIVERED'|'BOUNCED'|'FAILED'|'SKIPPED'|'UNKNOWN';
type CampaignStatus = 'BUILDING'|'READY'|'RUNNING'|'COMPLETED'|'PARTIAL'|'CANCELLED';
type CampaignType = 'GUEST_INVITATION'|'RSVP_REMINDER';
type RecipientSelection = {mode:'SELECTED';guestIds:Id[]} | {mode:'ALL_ELIGIBLE'};
type CampaignInput = {type:CampaignType;selection:RecipientSelection;
  reviewedGuestIds?:Id[];
  reviewedRecipientHash?:string;
  confirmation?:{recipientEmail:Email;invitationGeneration:Int;resendDeliveryId?:Id}};
type CampaignPreview = {selected:Int;eligible:Int;draftGuestIds:Id[];skipped:Int;
  reasons:Record<string,Int>;bulkAllowed:boolean;reviewedRecipientHash:string;
  recipients:Array<{id:Id;name:string;email?:Email;phone?:string;category?:string;
    familySide:FamilySide;reason:string|null}>;
  individual?:{recipientEmail?:Email;invitationGeneration:Int;
    latestDelivery?:{id:Id;status:DeliveryStatus};canResend:boolean}};
type CampaignDTO = Base & {type:CampaignType;status:CampaignStatus;expectedDeliveryCount:Int;
  counts:Record<DeliveryStatus,Int>;retryableFailedCount:Int;completedAt?:Instant;nextAttemptAt?:Instant};
type DeliveryDTO = Base & {guestId?:Id;recipientEmail:Email;purpose:string;status:DeliveryStatus;
  acceptedAt?:Instant;deliveredAt?:Instant;bouncedAt?:Instant;failureCode?:string};
```

| Method | Path | Access | Input / query | Success / response |
|---|---|---|---|---|
| POST | `/email-campaigns/preview` | O | CampaignInput | 200 CampaignPreview |
| POST | `/email-campaigns` | O | CampaignInput + Idempotency-Key | 202 CampaignDTO |
| GET | `/email-campaigns` | O | type, status, page, limit | 200 OffsetPage<CampaignDTO> |
| GET | `/email-campaigns/:campaignId` | O | — | 200 CampaignDTO |
| GET | `/email-campaigns/:campaignId/deliveries` | O | status, page, limit | 200 OffsetPage<DeliveryDTO> |
| POST | `/email-campaigns/:campaignId/continue` | O | — | 202 CampaignDTO |
| POST | `/email-campaigns/:campaignId/retry` | O | `{deliveryIds?:Id[]}` | 202 CampaignDTO |
| POST | `/email-campaigns/:campaignId/cancel` | O | — | 200 CampaignDTO |
| GET | `/guests/:guestId/email-deliveries` | O | page, limit | 200 OffsetPage<DeliveryDTO> |

Invitation emails require current issued credentials, recipient email and valid event eligibility. For Send All, the UI first confirms issuance for selected eligible draft guests and calls `/invitations/issue-batch` in bounded chunks, then refreshes the recipient preview and requires explicit send confirmation before creating a campaign for eligible issued guests. Approved bulk invitation previews return eligible draft IDs separately in draftGuestIds; eligible counts groups with a current issued credential and skipped counts excluded groups. The campaign itself sends only eligible issued invitations; a preview never generates links or sends messages. Revoked guests require explicit rotation before inclusion. `RSVP_REMINDER` includes only pending, issued, non-opted-out groups with valid email. Single invitation email or resend is a campaign with one selected guest; intentional resend uses a new request key. Preview performs no sends. `ALL_ELIGIBLE` resolves a bounded guest selection once at creation; freeze IDs and request fingerprint, so later new guests are not appended. Selected mode verifies all IDs are tenant-local. Reject disabled bulk operations before job creation, allowing only a tightly limited single-recipient path according to platform policy. Provider quotas are global as well as per-wedding; no batch exemption.

The organizer can choose **Send invitation** on the guest’s row to review the destination, RSVP, and latest delivery before confirming a send or resend. When needed, the same dialog saves the destination email and assigns a selected eligible event, then issues a draft link before creating the campaign. A one-guest invitation preview returns `individual` with the current recipient address and invitation generation. The UI echoes both on confirmation, and the service checks them when accepting the campaign and building its delivery. To deliberately resend, confirm against the latest accepted or delivered invitation using `resendDeliveryId`. Resend keeps the current link and RSVP. Definite failures use campaign retry, uncertain outcomes require reconciliation, and bounced addresses remain suppressed.

Invitation previews and creation exclude already queued and previously emailed recipients for the same guest, address, and link generation. Creation serializes this check across individual and bulk requests. An explicit resend is limited to one recipient and the confirmed delivery outcome. An invitation campaign with no remaining eligible recipients returns 409. Category-based sending uses the roster’s category filter and selected guest IDs.

The app confirms a campaign with the reviewed eligible guest IDs and the recipient hash from preview. Creation intersects those IDs with the authorized selection, validates the hash, and rechecks eligibility. The campaign stores the confirmed email addresses and link generations and skips recipients changed before materialization. Individually confirmed reminders also pin the reviewed email address and invitation generation. Manual RSVP reminders skip guests who have responded, opted out, passed the RSVP deadline, or lack a usable email or link. Existing queued, failed, or ambiguous attempts remain in the existing processing and retry flow. A provider-accepted reminder blocks another manual reminder for 24 hours for the same guest, address, and link generation. No automatic or scheduled reminders run.

Cancellation preserves ambiguous pending dispatches as UNKNOWN for reconciliation. Definite provider rejections do not retry automatically. An explicit retry of a definite guest failure uses the current sender configuration and a new provider key, subject to eligibility and quota checks. Organizer invitation responses can include a sanitized `emailFailureCode` and `emailNeedsReview`. Neither field contains a raw provider response. An in-flight or uncertain organizer email blocks issuing or resending for its recipient until resolved.

Idempotency: unique `(weddingId, requestKey)`; same normalized input returns existing campaign, different input with same key returns 409. Persist campaign BUILDING then materialize delivery/job records in bounded transactions; processor sends only READY/RUNNING campaigns. Expected count includes selected recipients that later become ineligible and are marked SKIPPED. Counts derive from delivery states. Job groups max 25 recipients initially; provider requests use frozen ordered payload and unique stable idempotency key. Retry only eligible definite failures and pending due jobs, not accepted/delivered or ambiguous UNKNOWN outcomes. Retry of definitive failure can create a new dispatch attempt with its own key, but not duplicate the same logical delivery record; preserve outcome history in job metadata. UNKNOWN requires provider reconciliation or explicit operator resolution. Cancellation stops unsent intents and marks them SKIPPED with cancellation reason; in-flight/accepted messages may still arrive. Campaign status PARTIAL indicates failed, skipped or uncertain outcomes; COMPLETED means all selected recipients accepted/delivered (later provider bounces may change summary). No claims that accepted means delivered or opened. No automatic WhatsApp, SMS or scheduled RSVP reminders.

Frontend polls campaign status while BUILDING/READY/RUNNING at modest intervals (e.g. 3–5 seconds with backoff); no WebSockets. Continue triggers bounded work for current wedding/campaign, subject to rate limits and leases. UI should not require page open for job durability; processing promptness depends on schedule/plan. Show quota delays and allow intentional retry. Avoid exposing encrypted payload, internal provider keys, raw job errors and unnecessary email contact data to non-organizers.

Example bulk request:

```http
POST /api/v1/email-campaigns
Idempotency-Key: campaign-demo-20261125-0001
Content-Type: application/json
```
```json
{"type":"GUEST_INVITATION","selection":{"mode":"ALL_ELIGIBLE"}}
```
```json
{"data":{"id":"674000000000000000000002","type":"GUEST_INVITATION","status":"BUILDING","expectedDeliveryCount":150,"counts":{"PENDING":0,"SENDING":0,"ACCEPTED":0,"DELIVERED":0,"BOUNCED":0,"FAILED":0,"SKIPPED":0,"UNKNOWN":0},"createdAt":"2026-11-25T12:00:00.000Z","updatedAt":"2026-11-25T12:00:00.000Z"}}
```

The BUILDING status can temporarily have fewer materialized delivery rows than expected. UI uses expectedDeliveryCount and status rather than presenting missing rows as failure.

### 6.15 Reports and exports (M19)

| Method | Path | Access | Query | Success / response |
|---|---|---|---|---|
| GET | `/reports/guests` | O | same guest filters as list, no pagination | 200 text/csv |
| GET | `/reports/confirmed-guests` | O | eventId, category, familySide | 200 text/csv |
| GET | `/reports/rsvp-summary` | O | optional eventId | 200 text/csv |
| GET | `/reports/expenses` | O | same expense filters as list, no pagination or sorting | 200 text/csv |
| GET | `/reports/vendors` | O | category, status, eventId | 200 text/csv |
| GET | `/reports/event-schedule` | O | from, to optional | 200 `{timezone:string,events:EventDTO[]}` |

Exports are bounded by tenant quotas, stream where necessary and include Content-Disposition with sanitized filename, UTF-8, `Cache-Control: private,no-store`. Guest columns: name,email,phone,category,familySide,invitationState,rsvpStatus,additionalGuests,confirmedAttendees,invitedEvents; invitedEvents contains assigned event names separated by a vertical bar. The confirmed export includes only eligible issued accepted groups. RSVP summary uses aggregate counts (no contact data). Expense columns include title, date, amountInPaise, currency, category, event/vendor label, payer, payment method, notes; never receipt URL. Vendor contact list uses businessName, category, contactPerson, phone, email, status, agreedCostInPaise, currency, organizer-supplied address. Escape CSV cells, neutralize formula triggers including leading whitespace/control characters before `=`, `+`, `-`, `@`. Exports should use the same predicates and calculation logic as UI. Print event schedule through authenticated responsive UI/browser print, not a separate PDF service. No bulk private data public endpoints.

### 6.16 Public marketing and support (M01), minimal platform operations (M21)

Public home, features, FAQ, theme previews, legal and contact pages are Next.js pages/static content, not separate CRUD APIs. A support contact can be a mailto link initially. Provide basic abuse report submission; no anonymous general-purpose outbound email relay.

```ts
type AbuseCategory = 'UNWANTED_PHOTO'|'SPAM'|'PRIVACY'|'OTHER';
type AbuseInput = {category:AbuseCategory;description:string;contactEmail?:Email};
type PlatformAccount = {id:Id;email:Email;status:'ACTIVE'|'SUSPENDED'|'DELETING';createdAt:Instant};
type PlatformWedding = {id:Id;status:'PLANNING'|'COMPLETED';lifecycle:'ACTIVE'|'SUSPENDED'|'DELETING';
  createdAt:Instant;retentionUntil?:Instant;bulkEmailEnabled:boolean;limits:UsageDTO['limits'];usage:UsageDTO['usage']};
type AbuseReportDTO = Base & AbuseInput & {weddingId?:Id;assetId?:Id;status:'OPEN'|'RESOLVED'|'DISMISSED';resolutionCode?:string};
```

| Method | Path | Access | Input / query | Success / response |
|---|---|---|---|---|
| POST | `/public/abuse-reports` | PUB | AbuseInput | 202 Ack |
| POST | `/abuse-reports` | O | AbuseInput | 202 Ack |
| POST | `/platform/session` | U + provisioned operator | `{currentPassword}` | 204 with operator cookie |
| DELETE | `/platform/session` | same-origin | — | 204 clears operator cookie |
| GET | `/platform/accounts` | P | status, page, limit | 200 OffsetPage<PlatformAccount> |
| POST | `/platform/accounts/:userId/suspend` | P | `{reasonCode:string,currentPassword:string}` | 200 PlatformAccount |
| POST | `/platform/accounts/:userId/restore` | P | `{currentPassword:string}` | 200 PlatformAccount |
| GET | `/platform/weddings` | P | lifecycle, status, page, limit | 200 OffsetPage<PlatformWedding> |
| POST | `/platform/weddings/:weddingId/suspend` | P | `{reasonCode:string,currentPassword:string}` | 200 PlatformWedding |
| POST | `/platform/weddings/:weddingId/restore` | P | `{currentPassword:string}` | 200 PlatformWedding |
| PATCH | `/platform/weddings/:weddingId/limits` | P | Partial<UsageDTO['limits']> + `{bulkEmailEnabled?,retentionUntil?:Instant|null}` | 200 PlatformWedding |
| GET | `/platform/usage` | P | from,to (bounded date range) | 200 `{mediaBytes:Int,emailAccepted:Int,vendorSearches:Int,jobFailures:Int,asOf:Instant}` |
| GET | `/platform/abuse-reports` | P | status, category, page, limit | 200 OffsetPage<AbuseReportDTO> |
| PATCH | `/platform/abuse-reports/:reportId` | P | `{status:"RESOLVED"|"DISMISSED",resolutionCode:string}` | 200 AbuseReportDTO |

Separate operator auth; provisioning out of band, no role-assignment API from public UI. Reauth destructive actions. Suspend account revokes sessions and authVersion; suspending a wedding increments `accessVersion` and `credentialVersion` atomically and stops new wedding access, uploads and sends. Organizer invitations, guest invitation tokens and the shared gallery link issued under older credential versions are revoked immediately. Restoration never decrements the version. An Admin explicitly reissues organizer invitations. An authorized organizer explicitly rotates guest and gallery credentials where needed. RSVP history remains intact. Do not restore DELETING resources. Guard suspension of last active Admin/last operator to avoid lockout (operator support procedure required for urgent abuse). Limit updates cannot reduce quotas below outstanding reserved + stored use without explicit operational resolution; per-wedding limits cannot exceed global policy. Operational usage is not product analytics and may be incomplete outside retention windows; label the period. Vendor search count derived from retained rate counters; for longer history use provider built-in metrics, not a new analytics collection. Platform responses omit private photos/financial records. Reports contain only submitted content and minimum needed identifiers; sanitize rendered text. Persist abuse reports as DDSD defines; action reason and actor logged with basic restricted server logs (no new user-facing activity log). Sensitive reauthentication passwords never logged.

The operator cookie is tied to the current authenticated session and expires after ten minutes. Setting a workspace retention deadline restricts access when it expires. An expired workspace retains its records until an authorized deletion.

### 6.17 Internal job processing and provider webhooks

These are not organizer or guest endpoints.

| Method | Absolute path | Access | Input | Success / response |
|---|---|---|---|---|
| GET | `/api/internal/jobs/process` | J | cron Authorization Bearer secret | 200 `{claimed:Int,completed:Int,deferred:Int,failed:Int}` |
| POST | `/api/v1/webhooks/resend` | H | raw signed provider body + signature headers | 204 |
| GET | `/api/health` | PUB | — | 200 `{status:"ok"}` |

Vercel Cron invokes GET; this is a restricted machine trigger exception to the general GET rule. Require server-configured cron secret, constant-time compare, no caching and no user-defined target/query parameters. Processor uses same service as bounded `after()` and authorized campaign continue. Acquire atomic job leases with fencing tokens and expiry, stop before function execution budget, persist retry/backoff and recover interrupted leases. No arbitrary executable job types; payload discriminated by DDSD. Do not hold MongoDB transaction open during provider calls. Before dispatch reserve global/wedding quota and freeze immutable payload. Resend idempotency is time-bounded; retries after ambiguous dispatch must use identical payload/key within provider window (currently documented 24h) or go to NEEDS_REVIEW. Webhook verification uses raw body, provider signature and replay/timestamp protections before parsing; persist dedupe event and update delivery atomically. Unknown provider ID remains PENDING for reconciliation; duplicates return 204. Invalid signature → 401/400, transient DB failure → 503 for provider retry. Do not store raw provider body or credentials. Liveness does not expose database details and is not a dependency readiness guarantee.

## 7. Asynchronous work and idempotency

| Operation | Synchronous boundary | Durable continuation | Client behavior |
|---|---|---|---|
| Signup/login/refresh | Credential/session commit | None | Update MeDTO, cache and cookies |
| Create wedding / join | Transaction commit | Organizer email delivery if applicable | Redirect only on committed success |
| RSVP | Scoped atomic replacement | On-screen confirmation | Update RSVP view; refetch on conflict |
| CSV import | Bounded chunk commit | None in V1 | Sequential chunks, report errors |
| Bulk email | Persist campaign intent | Materialize and process MongoDB batches | Poll / continue / retry |
| Media finalize | Persist processing intent | Sharp processing, R2 cleanup | Poll asset status |
| Album/media deletion | Mark inaccessible and queue job | R2 cleanup and metadata accounting | Hide immediately; refetch |
| Account/wedding deletion | Reauthenticate, mark and revoke | Checkpointed cleanup | Return to appropriate entry page |

Use an idempotency strategy appropriate to each resource: unique campaign keys, membership unique index, deterministic checklist keys, generation-based media finalization and revision-based RSVP replacement. Ordinary POST CRUD endpoints are not automatically exactly-once. UI disables duplicate submissions; after an ambiguous timeout, refetch before issuing a second create. Provider calls cannot participate in MongoDB transactions, so exactly-once external email delivery is not guaranteed; explicit uncertain states are required. Internal jobs have `PENDING`, `PROCESSING`, `COMPLETED`, `FAILED`, `CANCELLED`, `NEEDS_REVIEW`, separate from campaign and delivery states. Never expose raw job payloads via public APIs.

```mermaid
flowchart TD
    A[POST campaign] --> B[Persist BUILDING intent]
    B --> C[Materialize recipients and batches]
    C --> D[READY / RUNNING]
    D --> E[Claim bounded batch lease]
    E --> F{Eligible and quota available?}
    F -->|No| G[Skip or defer]
    F -->|Yes| H[Freeze payload and provider key]
    H --> I[Resend]
    I -->|Accepted| J[Store provider IDs]
    I -->|Definite temporary failure| K[Retry with backoff]
    I -->|Uncertain| L[Reconcile or NEEDS_REVIEW]
    J --> M[Signed webhook updates delivery]
    G --> N[Aggregate campaign state]
    M --> N
    K --> E
    L --> N
```

Vercel `after()` is bounded by route duration, not a durable worker. Cron frequency and Resend quotas constrain free-tier campaign throughput. Public production launch requires eligible hosting plan and processing cadence that meet actual demand; do not promise immediate delivery of 1,000 emails. Keep configuration adjustable without changing endpoint contracts.

## 8. Frontend API integration

- Implement a typed `apiFetch` helper for same-origin JSON, request correlation, error parsing and credentials. Do not expose JWTs to JS. CSV downloads and direct R2 upload have separate helpers.
- Query keys include current wedding ID where applicable and normalized filters; guest queries must not share organizer keys or persist credentials in offline storage. Clear private queries on logout, account claim, join/leave, removal or session revocation.
- Mutations invalidate relevant keys: events → dashboard/calendar/website; tasks → dashboard/calendar; expenses → summary/dashboard/vendor views; guest/RSVP → stats/dashboard; album/media → gallery/usage; invitations/campaigns → delivery history and guest view.
- Use optimistic UI only for reversible simple edits with revision checks and rollback. Do not optimistically display sent emails, confirmed payments, completed media processing or membership changes.
- Form errors map by `error.details[].field`; conflict responses prompt refetch; quota and provider failures show actionable guidance.
- Poll only active campaigns/uploads, pause when tab inactive where safe; no continuous general dashboard polling or WebSocket.
- The public and organizer views must use dedicated response projections. Server Components can reuse authorized domain services directly; no internal self-fetch round trip required for SSR reads.

## 9. Route organization and implementation conventions

```text
src/
  app/api/v1/
    auth/{signup,login,refresh,logout,forgot-password,reset-password,change-password,me}/route.ts
    users/me/route.ts
    weddings/route.ts
    weddings/current/route.ts
    organizers/route.ts
    organizers/invitations/route.ts
    events/route.ts
    events/[eventId]/route.ts
    tasks/route.ts
    expenses/route.ts
    vendors/route.ts
    guests/route.ts
    websites/current/route.ts
    albums/route.ts
    media/uploads/route.ts
    email-campaigns/route.ts
    public/invitations/[token]/route.ts
    public/galleries/[token]/route.ts
    webhooks/resend/route.ts
    platform/weddings/route.ts
  app/api/internal/jobs/process/route.ts
  app/api/health/route.ts
  server/
    auth/                     # identity, session, scoped guest credentials
    modules/<domain>/         # services, repositories, models, DTO mappers
    jobs/                     # shared bounded processors
    integrations/             # R2, Resend, Places, YouTube URL parser
    http/                     # request context, response/error helpers
  shared/contracts/           # safe types/Zod schemas; no server secrets
```

Illustrative layout; each nested route gets its own route.ts. Use Node.js runtime for database, crypto and Sharp. Route files remain thin: parse URL/body, validate Zod, authorize, call service, map response and errors. Avoid a redundant controller class or generic repository abstraction that hides tenant scope. Server-only code guarded from client imports. Production logging uses request ID, operation, sanitized error code, duration, status; redact cookies, passwords, tokens, private URL paths and provider payloads. Environment variables validated server-side. API keys never prefixed NEXT_PUBLIC. Route error handling maps expected domain errors explicitly; unexpected failures log internally and return generic 500.

## 10. OpenAPI documentation plan

Use OpenAPI 3.1 with `/api/v1` server URL. Define reusable schemas for IDs, local dates, instants, pagination, errors, role enums, all module DTOs and inputs. Define cookie auth for access and refresh endpoints; guest token path parameters and explicit access scope descriptions; provider-specific webhook signatures and internal cron bearer auth. Mark credentials `writeOnly`, omit actual token values in examples, mark response-only fields `readOnly`. Each operation has stable `operationId`, tags, parameters, request body schema, response schema/status, relevant security and documented conflicts. Use Zod as runtime validation source; choose Zod-to-OpenAPI tooling only after checking compatibility with chosen versions. Swagger UI may be dev-only or restricted; do not make internal admin endpoints publicly interactive.

Illustrative OpenAPI fragment (not a complete machine-readable specification):

```yaml
openapi: 3.1.0
info:
  title: Make My Marriage API
  version: 1.0.0
servers:
  - url: /api/v1
paths:
  /tasks/{taskId}:
    patch:
      operationId: updateTask
      tags: [Tasks]
      security:
        - organizerCookie: []
      parameters:
        - name: taskId
          in: path
          required: true
          schema: { type: string, pattern: '^[a-fA-F0-9]{24}$' }
      requestBody:
        required: true
        content:
          application/json:
            schema:
              type: object
              additionalProperties: false
              required: [expectedRevision]
              properties:
                expectedRevision: { type: integer, minimum: 0 }
                status: { type: string, enum: [PENDING, IN_PROGRESS, COMPLETED] }
              description: Reduced example; full task patch also includes editable task fields.
      responses:
        '200':
          description: Updated task
        '401':
          description: Authentication required
        '404':
          description: Task unavailable in current tenant
        '409':
          description: Revision conflict
        '422':
          description: Invalid task data
components:
  securitySchemes:
    organizerCookie:
      type: apiKey
      in: cookie
      name: mmm_access
```

This fragment illustrates conventions, not all TaskDTO properties. A full OpenAPI YAML/JSON artifact and generated client types should be produced alongside implementation and checked for runtime contract drift. No additional API gateway is required.

## 11. API security and operational controls

| Control | API requirement |
|---|---|
| Tenant isolation | Resolve context per request; scoped child queries, projections and references; foreign IDs 404 |
| Account/session | Argon2id, signed typed JWTs, rotating refresh digest, active session/authVersion checks |
| CSRF | Same-origin validation on cookie/browser mutations, secure cookies, appropriate content types |
| Guest access | High-entropy scoped tokens, no-store, revocation/generation checks, no token leakage |
| Object storage | Short-lived grants, no arbitrary keys, size/dimension limits, immutable validated variants |
| Provider abuse | Server-only API keys, quotas, rate limits, allowlisted hosts/URLs, signed webhooks |
| NoSQL injection | Strict schemas, safe query construction, no client-supplied operators or raw sorting |
| Rate limiting | MongoDB atomic counters for sensitive operations; per-user, wedding, credential and global limits |
| Concurrency | Unique indexes, revisions, access guards and job leases; retry transaction conflicts selectively |
| Data deletion | Admin/owner reauthentication, mark inaccessible first, recoverable jobs and retention |
| Logging | Request correlation, redaction, basic server logs; no analytics or external monitoring |

Rate windows and thresholds remain configurable; do not hardcode provider allowance as a customer entitlement. Apply global email budget to password recovery and organizer emails as well as guest campaigns. Never allow a user to choose the outbound sender or arbitrary email HTML. Validate webhook signature before rate/processing trust. Limit response sizes; cap list, CSV and batch body lengths before parsing. Protect media decompression and database aggregation from unbounded resource use. Validate provider-specific data storage/attribution rules before production. Document the retention of any provider-managed copies separately from application deletion. Signed URLs remain usable until expiry. Internal cron and provider credentials require separate secrets and rotation procedures.

## 12. API acceptance and integration tests

Use Vitest with isolated MongoDB test deployment supporting transactions, route-level HTTP tests and Playwright for critical end-to-end flows. Mock R2/Resend/Places for ordinary tests and separately test real sandbox integrations before launch. Test generated OpenAPI contracts when available. Do not run tests against production weddings.

| Area | Required scenario | Expected behavior |
|---|---|---|
| Auth | Signup without email verification | 201, valid session, no mandatory verification gate |
| Auth | Wrong password / unknown address | Generic 401, rate limiting |
| Auth | Password recovery for unknown email | Same public 202 response as known email |
| Auth | Refresh rotation/reuse/concurrency | One atomic winner, stale family policy, safe re-login |
| Auth | Logout and password reset | Old protected requests denied |
| Membership | Concurrent create/join | At most one active membership |
| Membership | Invite existing unproven email | Fresh credential claim, revoke old sessions before join |
| Membership | GET invite by link scanner | No membership or token consumption |
| Membership | Manager removes organizer | 403 |
| Membership | Remove/demote last Admin | 409; invariant preserved |
| Tenant | Foreign event/task/expense/media ID | 404, no side effect or data disclosure |
| Events | Invalid date/time or private event issue | 422/409, no invalid public access |
| Events | Cancel/delete event with expense | Expense preserved; guest dependencies handled |
| Tasks | Concurrent revision changes | One update succeeds; stale revision 409 |
| Tasks | Apply same template twice | No duplicate template-item/event task |
| Expenses | 1234567 paise and vendor agreed cost | Exact sum, no double counting |
| Guests | Import CSV with invalid/duplicate rows | Explicit per-row results, no automatic merges |
| Guests | Revoked/draft group accepted in history | Excluded from active attendance total |
| RSVP | +3 accepted then declined | Headcount 4 then 0, no duplicate counters |
| RSVP | Repeat/stale/concurrent update | Existing state or 409, never inflated count |
| RSVP | Expired deadline or revoked token | 409 valid closed invitation / 404 invalid credential |
| Website | Publish/unpublish/private event | Correct visibility and no stale public cache |
| Website | Slug collision | Unique suffix or explicit conflict |
| Media | Direct upload wrong size/type | Failed validation; never AVAILABLE |
| Media | Concurrent uploads beyond quota | Atomic reservation rejects excess |
| Media | Finalize retry and interrupted job | One logical asset, no double accounting |
| Media | Gallery rotate during processing | Stale upload not published |
| Media | Guest tries receipt/profile download | Denied |
| Media | Delete asset/album | Block new access, cleanup resumes safely |
| Email | Same campaign key repeated | Same campaign; changed payload 409 |
| Email | Retry after accepted or UNKNOWN | No blind resend |
| Email | Reminder eligibility changes | Skip ineligible/opted-out recipients before dispatch |
| Email | Provider quota exhausted | Pending/deferred, truthful status and retry timing |
| Webhook | Replay/out-of-order/early event | Deduped, reconciled, no invalid state regression |
| Reports | Export malicious formula-like cell | Safe spreadsheet text, current tenant only |
| Platform | Wedding Admin accesses operator API | 403 |
| Lifecycle | Suspended/deleting wedding accessed | Denied; no new uploads or sends |
| Internal | Cron without secret | Denied |
| Privacy | Inspect public response/log/cache | No non-published organizer contacts, finance, storage keys or raw secrets |

Load tests use representative 1,000 guests, 5,000 photos and bounded event/task collections; test concurrent RSVP, uploads, campaign progress and provider failures. Performance targets inherited from SDAD; not measured guarantees. Verify API body and duration constraints on target Vercel plan, region connectivity and failure handling for the final deployment.

## 13. Implementation order and PRD traceability

| Milestone | API groups | PRD modules |
|---|---|---|
| 1 Foundation | auth, users, weddings, organizers, dashboard skeleton | M01–M05, M20 |
| 2 Planning | events, tasks, checklists, calendar, expenses, vendors | M04, M06–M10 |
| 3 Guests | guests/import, invitation issue/share/revoke, RSVP, email campaigns | M12–M14, M18 |
| 4 Website | themes, website config, publish, scoped website, livestreams | M15, M17 |
| 5 Memories | albums, gallery links, media uploads/finalize/download, reports | M16, M20 |
| 6 Settings, reports and operations | vendor discovery, exports, platform ops, provider webhooks, cron, security/load tests | M11, M19, M21 |

Landing pages, theme preview graphics, client QR generation, manual WhatsApp links, PWA install and browser print are UI responsibilities, not unnecessary database-backed endpoints. Security, permissions, tests, background durability and failure handling are implemented as each milestone needs them; do not postpone provider/webhook requirements for already released email features.

## 14. Decisions introduced and items to verify

The approved product and architectural decisions remain unchanged. This API document introduces implementation defaults to remove ambiguity. They should be reviewed when implementing the relevant modules.

| Item | Decision / status |
|---|---|
| REST naming | Current-wedding singleton plus tenant-derived child routes |
| DTO envelope | `data` plus list `meta`; centralized `error` envelope |
| Update concurrency | expectedRevision on DDSD revisioned resources; no extra version collection |
| Checklist dedupe | Approved `checklistItemKey` and `checklistDedupKey` with partial unique index |
| CSV import | Preview + bounded JSON commit, no persistent import sessions |
| Bulk sending | Bounded batch issuance before campaign creation; send only eligible issued links |
| Invitation message | Approved optional plain text on guest record, up to 2,000 characters |
| Guest media | Shared gallery access, no individual uploader identity; technical validation only |
| Account security | Mailbox-based claim during invite/recovery, no signup verification gate |
| Website access | Separate scoped invite website endpoint; stable slug after publishing |
| Gallery sharing | Separate shared link/QR, no automatic exposure via public website or invitation |
| Receipt files | JPEG, PNG and WebP initially. PDF and HEIC are outside the initial allowlist |
| Defaults | Password length, pagination, batch sizes, token TTL, signed URL TTL proposed/configurable |
| Operator usage | Bounded operational counters; no historical analytics system |
| OpenAPI | Full machine-readable contract generated/maintained in implementation; fragment here is illustrative |
| Testing | Routes, DTOs and provider behaviors specified but not implemented/live-tested |
| Completion | Final quotas, retention, hosting eligibility, cron cadence, provider plans, rate limits, privacy/legal review and the deployed acceptance checks |

Potential refinements requiring no new V1 infrastructure: use scoped cookies for clean guest URLs if necessary; add durable generic idempotency keys only if observed retry patterns justify it. These are not hidden requirements. All decisions must respect approved exclusions (no Redis, analytics, mandatory signup verification or manual moderation).

## 15. References and follow-on deliverables

Internal baseline documents:
- Product Requirements Document v1.0 (approved conversation, superseded where explicitly amended).
- Make My Marriage System Design & Architecture Document v1.0.
- Make My Marriage Database Design & Schema Document v1.0.

Official technical references (verify provider plan limits at implementation/launch):
- Next.js Route Handlers: https://nextjs.org/docs/app/getting-started/route-handlers
- Next.js `after()`: https://nextjs.org/docs/app/api-reference/functions/after
- Cloudflare R2 presigned URLs: https://developers.cloudflare.com/r2/api/s3/presigned-urls/
- Cloudflare R2 CORS: https://developers.cloudflare.com/r2/buckets/cors/
- Google Places policies: https://developers.google.com/maps/documentation/places/web-service/policies
- Google Places field masks: https://developers.google.com/maps/documentation/places/web-service/choose-fields
- Resend batch idempotency: https://resend.com/changelog/batch-idempotency-keys/
- Resend idempotency keys: https://resend.com/docs/dashboard/emails/idempotency-keys
- Vercel Cron usage and pricing: https://vercel.com/docs/cron-jobs/usage-and-pricing
- OWASP password storage: https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html
- OpenAPI specification: https://spec.openapis.org/oas/v3.1.0

Next deliverables: UI/UX specification (page inventory, actions and states mapped to APIs), low-level design (module algorithms, exact service boundaries), then project setup and development roadmap. During implementation, produce the full OpenAPI document, executable Zod schemas, typed client helpers and contract tests. No code or deployed service is implied by approval of this design.

---

**End of API Design & Specification Document — v1.0**
