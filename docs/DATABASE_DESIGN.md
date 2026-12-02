# Make My Marriage
## Database Design & Schema Document (DDSD)

**Version:** 1.0  
**Date:** 25 November 2026  
**Status:** Proposed implementation baseline for review  
**Product baseline:** PRD v1.0, as amended by approved architecture decisions  
**Architecture baseline:** System Design & Architecture Document (SDAD) v1.0  
**Database:** MongoDB Atlas · Mongoose · TypeScript · Zod  
**Scope:** V1 deployed application

## 1. Executive summary

Make My Marriage uses a shared MongoDB database with shared collections. Wedding is the tenant boundary. All private wedding records are accessible only through an authorized wedding context; guests never acquire organizer accounts. One active membership per organizer is enforced in the database while multiple organizers can collaborate within one wedding. The model supports custom ceremonies, tasks, actual expenses, vendors, grouped invitations, one RSVP per guest group, one wedding website, private albums, a shared gallery link, YouTube livestreams and persistent email batches.

The design uses embedding for bounded data that is normally read or changed together, and references for independently growing records. MongoDB stores file metadata; Cloudflare R2 stores binary media. Dashboard totals are calculated from source records, not duplicated counters. No Redis, budget planning, guest accounts, manual photo approval, compulsory email verification, analytics or real-time infrastructure is introduced.

This document defines physical collection names, field types, indexes, validation rules, consistency boundaries, migrations and lifecycle behavior. The schema declarations are implementation specifications, not a generated or tested Mongoose codebase. Full API request/response contracts and service-level algorithms remain separate deliverables.

## 2. Design decisions and assumptions

| Area | Decision |
|---|---|
| Tenancy | Shared database, shared collections, `weddingId` on tenant documents |
| Identity | Global users; separate wedding memberships |
| Authentication | Custom JWT access and rotating refresh tokens backed by MongoDB sessions |
| Email ownership | No signup verification requirement; secure invitation/account-claim flow |
| Primary keys | MongoDB ObjectId |
| Naming | snake_case collections; camelCase fields; uppercase enums |
| Monetary values | Integer paise, INR; safe integer validation |
| Time | UTC instants, local date strings for date-only fields, IANA wedding timezone |
| RSVP | Embedded in guest, one active response per invitation group |
| Guest credentials | Separate current invitation record per guest; one current shared gallery credential per wedding |
| Website | One configuration document per wedding; stable unique slug |
| Files | One unified `media_assets` collection, private R2 object keys and metadata |
| Jobs | MongoDB-backed bounded email batches and cleanup/media jobs as needed |
| Transactions | Selective multi-document consistency; atomic updates for single-document operations |
| Deletion | Dependency-aware hard deletion for simple records; staged deletion for external side effects |
| Schema evolution | Explicit migrations and index creation, no destructive automatic production synchronization |

### 2.1 Refinements to the SDAD collection inventory

The SDAD intentionally left physical collection boundaries open. This design consolidates `photos` and metadata for profile pictures, cover images and receipts into `media_assets`. Gallery photos are assets with an album reference, not duplicate photo documents. It adds small operational collections for campaign progress, rate counters, webhook deduplication and abuse reports. These are persistence details, not new user-facing modules or services. Built-in themes, default categories and checklist templates remain code constants; custom category names are bounded arrays in the wedding settings.

The model below has 23 collections (including operational collections). They can be introduced milestone by milestone; no need to create all of them at project setup. No additional database is required for application features.

### 2.2 Design targets versus entitlements

| Resource | Representative per-wedding target |
|---|---:|
| Active organizers | 10 |
| Events | 30 |
| Tasks | 500 |
| Expenses | 1,000 |
| Vendors | 100 |
| Invitation groups | 1,000 |
| Gallery photographs | 5,000 |
| Albums | 30 |

The figures are load-test targets, not guaranteed free-tier limits. Initial quotas can be lower (e.g. 2 GB media storage) and are configurable. Guests may represent several attendees each. Thousands of future active weddings require capacity measurements and likely paid infrastructure. No database sharding is planned for V1.

## 3. Collection inventory and ownership

| # | Collection | Scope | Owner / purpose |
|---:|---|---|---|
| 1 | `users` | Global | Auth / profile / platform access |
| 2 | `sessions` | Global | Refresh sessions and revocation |
| 3 | `password_reset_tokens` | Global | Single-use account recovery |
| 4 | `weddings` | Tenant root | Workspace, settings, usage reservations |
| 5 | `wedding_memberships` | Tenant | User-role relationships |
| 6 | `organizer_invitations` | Tenant | Single-use joining invitations |
| 7 | `events` | Tenant | Ceremonies and venue information |
| 8 | `tasks` | Tenant | Checklist tasks and assignments |
| 9 | `expenses` | Tenant | Actual expenditures |
| 10 | `vendors` | Tenant | Managed vendors |
| 11 | `guests` | Tenant | Guest groups, event assignments and embedded RSVP |
| 12 | `guest_invitations` | Tenant | Current personalized access credential |
| 13 | `wedding_websites` | Tenant | Themes, content, publication |
| 14 | `albums` | Tenant | Photo grouping and guest visibility |
| 15 | `media_assets` | Tenant or user | Uploaded file metadata, processing and quota lifecycle |
| 16 | `gallery_access_links` | Tenant | One current shared gallery credential |
| 17 | `livestreams` | Tenant | One YouTube configuration per event |
| 18 | `email_campaigns` | Tenant | Bulk request and aggregate progress context |
| 19 | `email_deliveries` | Tenant or global auth | Per-recipient delivery outcomes |
| 20 | `jobs` | Tenant or system | Persistent bounded processing |
| 21 | `rate_limits` | Operational | Expiring atomic counters |
| 22 | `provider_webhook_events` | Operational | Resend event deduplication and reconciliation |
| 23 | `abuse_reports` | Tenant or system | Minimal internal abuse/support handling |

Operational records with tenant ownership must carry weddingId. Global reset/session/auth email records are accessed only through dedicated internal identity services, never through arbitrary wedding-scoped endpoints. The exceptions for `media_assets`, `email_deliveries`, `jobs` and `abuse_reports` are explicitly constrained in their schemas.

## 4. Relationships and ER diagrams

MongoDB does not automatically enforce foreign keys or cascade references. These diagrams represent logical cardinality; services and indexes enforce actual integrity.

```mermaid
erDiagram
    USER ||--o{ SESSION : opens
    USER ||--o{ PASSWORD_RESET_TOKEN : requests
    USER ||--o{ WEDDING_MEMBERSHIP : holds_history
    WEDDING ||--|{ WEDDING_MEMBERSHIP : contains
    WEDDING ||--o{ ORGANIZER_INVITATION : issues
    WEDDING ||--o{ EVENT : schedules
    WEDDING ||--o{ TASK : tracks
    WEDDING ||--o{ EXPENSE : records
    WEDDING ||--o{ VENDOR : manages
    WEDDING_MEMBERSHIP o|--o{ TASK : assigned
    EVENT o|--o{ TASK : relates
    EVENT o|--o{ EXPENSE : relates
    VENDOR o|--o{ EXPENSE : relates
    VENDOR }o--o{ EVENT : serves
```

*Figure 1 — Identity, membership and planning. At most one membership per user is active; at least one active Admin exists per active wedding.*

```mermaid
erDiagram
    WEDDING ||--o{ GUEST : contains
    GUEST ||--o| GUEST_INVITATION : current_credential
    GUEST }o--o{ EVENT : invited_to
    WEDDING ||--o| WEDDING_WEBSITE : configures
    WEDDING ||--o{ ALBUM : owns
    EVENT o|--o{ ALBUM : associated
    ALBUM o|--o{ MEDIA_ASSET : groups
    WEDDING ||--o{ MEDIA_ASSET : owns
    USER o|--o{ MEDIA_ASSET : profile_owner
    WEDDING ||--o| GALLERY_ACCESS_LINK : current
    EVENT ||--o| LIVESTREAM : embeds
    GUEST {
        ObjectId weddingId
        ObjectIdArray invitedEventIds
        int maxAdditionalGuests
        Embedded RSVP
    }
```

*Figure 2 — Guest and media relationships. RSVP has no separate collection. Gallery access is distinct from a personalized invitation. Asset ownership is exclusive: wedding or user.*

```mermaid
erDiagram
    WEDDING ||--o{ EMAIL_CAMPAIGN : initiates
    EMAIL_CAMPAIGN o|--o{ EMAIL_DELIVERY : groups
    JOB o|--o{ EMAIL_DELIVERY : batches
    GUEST o|--o{ EMAIL_DELIVERY : recipient
    ORGANIZER_INVITATION o|--o{ EMAIL_DELIVERY : recipient
    EMAIL_DELIVERY o|--o{ PROVIDER_WEBHOOK_EVENT : reconciles
    WEDDING ||--o{ JOB : schedules
```

*Figure 3 — Durable email processing. Auth emails can be global and have no campaign. Each sending job has an immutable ordered batch of delivery IDs.*

### 4.1 Embedding versus references

| Embed | Reference / separate collection |
|---|---|
| Couple names and wedding settings | Members, events, tasks, expenses |
| Bounded structured locations | Users and membership identities |
| RSVP and invited event IDs (bounded) in guest | Invitation credential and delivery history |
| Website theme configuration | Website itself and media assets |
| Asset variants (original/thumbnail) | All gallery photographs as individual documents |
| Wedding quotas and byte counters | Jobs and recipient outcomes |
| Small custom category arrays | Unbounded records and independent lifecycles |

Never embed all guests, photos, tasks or expenses into a wedding document. Do not embed email delivery history within guests. Avoid unrestricted Mixed objects and unbounded arrays. MongoDB's document size limit is an upper bound, not a target for application documents.

## 5. Schema conventions

The tables and schema signatures in §6 define physical fields. `Id` means BSON ObjectId; `Date` means BSON Date; `LocalDate` means validated YYYY-MM-DD string; `Int` means nonnegative safe integer unless explicitly described otherwise. `?` means optional and normally omitted rather than null. Required fields without `?` must be present; a default is supplied where specified. Embedded structures do not have their own `_id` unless stated. Every collection has an ObjectId `_id`, `createdAt` and `updatedAt` (Mongoose timestamps), except operational TTL counters may use only the timestamps needed. All collections use strict field definitions; JSON/DTO outputs convert ObjectIds to strings and dates to ISO strings.

Use explicit collection names in Mongoose (`collection: 'wedding_memberships'`) to avoid pluralization surprises. Set `strict: 'throw'` for write schemas where practical, `strictQuery` explicitly, and validate whitelisted input with Zod before constructing queries. Sensitive fields use `select: false` where appropriate, plus explicit response DTOs; field selection is defense in depth, not authorization.

### 5.1 Shared value objects

```ts
// Specification notation; actual Mongoose sub-schemas use _id: false.
type Id = ObjectId;
type LocalDate = string; // YYYY-MM-DD, valid Gregorian date

type Location = {
  venueName?: string;
  addressLine1?: string;
  addressLine2?: string;
  locality?: string;
  city?: string;
  district?: string;
  state?: string;
  postalCode?: string;
  countryCode: string; // default IN
  latitude?: number;
  longitude?: number;
  googlePlaceId?: string;
  mapsUrl?: string;
};

type ProtectedToken = {
  digest: string; // SHA-256 of high-entropy random token, hex or base64url
  encryptedValue?: string; // authenticated ciphertext incl. nonce/tag if re-sharing required
  keyVersion?: string;
};
```

Coordinates must be a pair or both absent; latitude between -90 and 90, longitude between -180 and 180. Use one canonical representation in V1: latitude/longitude fields. No 2dsphere index is necessary until database-side spatial search is introduced. If GeoJSON is added later, its order is longitude then latitude. Google-derived content is not persisted unless allowed by provider terms; store Place IDs and organizer-supplied details, not raw provider results.

Normalize emails by trimming and lowercasing consistently for identity comparison; do not strip plus aliases or dots. Keep original display email if needed. Normalize categories and slugs with deterministic rules. Monetary integers use Mongoose Number with `Number.isSafeInteger` and a bounded maximum (proposed individual record cap 10^12 paise); all application totals must stay within safe integer range. Dates used for deadlines and sessions are checked at request time; TTL is cleanup only. Store date-only wedding/expense/task dates as strings, not midnight UTC instants. For events with times, store UTC `startsAt`/`endsAt` plus local date fields for date-only scheduling; derive local dates from UTC and wedding timezone when times exist. A timezone change requires explicit review of scheduled instants; do not silently shift events.

### 5.2 Suggested field limits

| Field | Proposed maximum / validation |
|---|---|
| Name/title | 120 characters (person names 100) |
| Email | 254 characters, syntax validated |
| Phone | 32 characters; normalize where possible |
| Short labels/categories | 64 characters |
| Description/notes | 2,000 characters; website welcome/story 4,000 |
| URLs | 2,048 characters, approved protocol/provider |
| Slug | 100 lowercase URL-safe characters |
| Invited event IDs / vendor event IDs | 30 unique IDs initially |
| Custom categories | 50 per category type |
| Additional guests | 0–20; proposed default allowance 5 |
| Photo file size | 15 MB proposed; enforce bytes server-side |

These are proposed implementation defaults, and do not override approved operational limits. Validate bounds at API and model levels, with tenant-specific quotas checked by services. Required conditional fields and cross-document checks cannot rely on Mongoose alone.

## 6. Physical collection schemas and indexes

Index notation: `U` = unique; `P` = partial filter; `TTL` = `expireAfterSeconds: 0` on a single Date field. All listed indexes are proposed V1 indexes. `_id` index is implicit and not repeated. Compound index direction is explicit where ordering matters; `1` ascending and `-1` descending. Start with these indexes, measure query plans, and add/remove only through migrations. Security-sensitive projections exclude credential digests, ciphertext, password hashes and provider payloads.

### 6.1 `users` — Global organizer identity

```ts
{
  name: string;
  email: string;
  normalizedEmail: string;
  passwordHash: string;
  status: 'ACTIVE' | 'SUSPENDED' | 'DELETING'; // ACTIVE default
  emailOwnershipProvenAt?: Date; // internal evidence from invite/recovery; no signup gate
  profileAssetId?: Id; // USER-owned PROFILE asset
  platformRole: 'NONE' | 'OPERATOR'; // NONE default, never self-assignable
  authVersion: Int; // 0 default; bump when credentials or account access changes
  passwordChangedAt?: Date;
  lastLoginAt?: Date;
}
```

| Index | Purpose |
|---|---|
| `{normalizedEmail:1}` U | Unique login identity |
| `{status:1, createdAt:-1}` | Restricted platform listing |

Hash passwords with Argon2id; no plaintext credentials, reset codes or access JWTs. Auth version invalidates earlier credentials after account claim/reset. Account suspension takes effect on protected requests. No mandatory email verification and no `UNVERIFIED` status gating signup. A platform operator role is independent of wedding roles and provisioned out of band. On account deletion, revoke sessions, preserve tenant records, detach profile asset and pseudonymize historical actor labels where required; remove global identity after lifecycle completion. Email changes are deferred unless mailbox proof is implemented.

### 6.2 `sessions` — Persistent refresh sessions

```ts
{
  userId: Id;
  refreshDigest: string;
  generation: Int; // starts at 0
  authVersion: Int; // snapshot from User
  expiresAt: Date; // absolute session expiry
  lastUsedAt: Date;
  revokedAt?: Date;
  revokeReason?: 'LOGOUT' | 'PASSWORD_RESET' | 'REUSE' | 'SUSPENSION' | 'ACCOUNT_CLAIM';
}
```

| Index | Purpose |
|---|---|
| `{userId:1, revokedAt:1}` | Revoke all user sessions |
| `{expiresAt:1}` TTL | Remove expired sessions |

JWT access tokens include user ID and session ID, not authoritative wedding permissions. Refresh JWTs include session ID and generation; store only current token digest. Rotation uses compare-and-swap on `_id`, generation, digest, non-revoked state, matching auth version and expiry. Validly signed older generation reuse triggers the selected security policy (revoke session family and require login); client single-flight prevents routine parallel refresh. Access checks include session/account status, auth version and expiry so logout and resets do not depend on TTL or JWT expiry alone. Proposed 15-minute access and 7-day absolute refresh lifetime.

### 6.3 `password_reset_tokens` — Account recovery

```ts
{
  userId: Id;
  tokenDigest: string;
  authVersion: Int;
  expiresAt: Date;
  consumedAt?: Date;
  revokedAt?: Date;
}
```

| Index | Purpose |
|---|---|
| `{tokenDigest:1}` U | Resolve recovery token |
| `{userId:1, createdAt:-1}` | Invalidate earlier reset requests |
| `{expiresAt:1}` TTL | Remove expired credentials |

Random high-entropy single-use token, proposed 15-minute expiry. A successful reset consumes the token, changes the hash, increments user authVersion, records mailbox proof and revokes sessions in one transaction. A GET link open must not consume the credential. The same transaction invalidates remaining old-version reset tokens logically; explicit revocation is optional cleanup.

### 6.4 `weddings` — Tenant root

```ts
{
  title: string;
  couple: { partnerOneName: string; partnerTwoName: string };
  weddingDate?: LocalDate;
  timezone: string; // Asia/Kolkata
  location?: Location;
  tradition?: string;
  description?: string;
  estimatedGuestCount?: Int;
  coverAssetId?: Id;
  coupleAssetId?: Id;
  createdByUserId: Id;
  status: 'PLANNING' | 'COMPLETED'; // PLANNING
  lifecycle: 'ACTIVE' | 'SUSPENDED' | 'DELETING'; // ACTIVE
  completedAt?: Date;
  retentionUntil?: Date;
  membershipVersion: Int; // transaction guard for membership changes
  accessVersion: Int; // lifecycle and guest policy guard
  credentialVersion: Int; // starts at 0, increments on suspension to invalidate wedding links
  settings: {
    currency: 'INR';
    rsvpDeadlineAt?: Date;
    defaultAdditionalGuests: Int; // 5
    galleryEnabled: boolean; // false until enabled
    guestUploadsEnabled: boolean; // false until enabled
    customExpenseCategories: string[];
    customVendorCategories: string[];
    customGuestCategories: string[];
    bulkEmailEnabled: boolean; // false for uncontrolled high-volume sending
  };
  limits: {
    maxOrganizers: Int;
    maxEvents: Int;
    maxTasks: Int;
    maxExpenses: Int;
    maxVendors: Int;
    maxGuests: Int;
    maxAlbums: Int;
    maxPhotos: Int;
    storageBytes: Int;
    dailyWeddingEmails: Int;
    dailyVendorSearches: Int;
  };
  usage: {
    reservedMediaBytes: Int; // 0
    storedMediaBytes: Int; // 0
    reservedPhotoCount: Int; // 0
    storedPhotoCount: Int; // 0
  };
}
```

| Index | Purpose |
|---|---|
| `{lifecycle:1, createdAt:-1}` | Platform operational listing |
| `{status:1, retentionUntil:1}` | Find completed weddings needing retention review |

Root tenant ID is `_id`. No redundant `weddingId`. Ordinary business data shared by Admin and Manager; limits, bulk enablement and internal suspension cannot be mass-assigned from wedding settings. `createdByUserId` is historical, not a permanent owner role. All weddings must have an active Admin until deletion. Retention timestamps initiate a cleanup/export workflow rather than TTL-deleting a wedding. Storage counters are intentionally persisted for atomic quota reservations; dashboard expense/RSVP/task totals are not. Small count quotas can be enforced using a shared wedding transaction guard when strict concurrent enforcement is required; count-based checks alone are advisory under concurrency.

### 6.5 `wedding_memberships` — Wedding organizer relationships

```ts
{
  weddingId: Id;
  userId: Id;
  role: 'ADMIN' | 'MANAGER';
  relationshipLabel?: string;
  status: 'ACTIVE' | 'REMOVED' | 'LEFT';
  invitedByUserId?: Id;
  accessHeldAt?: Date; // an unresolved ownership conflict blocks workspace access
  joinedAt: Date;
  endedAt?: Date;
  endedByUserId?: Id;
}
```

| Index | Purpose |
|---|---|
| `{userId:1}` U, P `{status:'ACTIVE'}` | One active wedding membership per account globally |
| `{weddingId:1, status:1, role:1}` | Organizer list, Admin checks and guard |
| `{weddingId:1, userId:1, createdAt:-1}` | Membership history |

An active record can be found by user ID without accepting client-provided tenant IDs. A membership with an ownership access hold still occupies the active unique slot. Authorization excludes it until a secure support resolution clears the hold. Preserve inactive membership history; rejoining creates a new active membership. Task assignment references membership ID, not just user ID, preventing references to unrelated or former organizers. Membership create/remove/demotion/leave operations serialize on the wedding membershipVersion guard in a transaction. Never allow the final Admin to be removed or demoted. Managers have ordinary planning access but cannot manage organizers.

### 6.6 `organizer_invitations` — Joining credentials

```ts
{
  weddingId: Id;
  recipientEmail: string;
  normalizedRecipientEmail: string;
  role: 'ADMIN' | 'MANAGER';
  invitedByUserId: Id;
  credentialVersion: Int; // wedding credential version at issuance
  tokenDigest: string;
  encryptedToken?: string;
  keyVersion?: string;
  status: 'PENDING' | 'ACCEPTED' | 'CANCELLED' | 'EXPIRED';
  expiresAt: Date;
  acceptedAt?: Date;
  acceptedByUserId?: Id;
  cancelledAt?: Date;
  purgeAt?: Date; // set only after terminal retention period
}
```

| Index | Purpose |
|---|---|
| `{tokenDigest:1}` U | Token lookup |
| `{weddingId:1, normalizedRecipientEmail:1}` U, P `{status:'PENDING'}` | Prevent two pending invites for same intended recipient |
| `{weddingId:1, status:1, createdAt:-1}` | Admin invitation list |
| `{status:1, expiresAt:1}` | Expiry cleanup |
| `{purgeAt:1}` TTL | Purge retained terminal records |

Proposed 7-day validity. Expired pending rows are marked EXPIRED before a replacement is issued, inside a transaction or compare-and-swap flow. Resend can rotate the token, cancelling the old credential before enqueueing a new email. Accept only with possession of valid token and matching intended normalized email. If that email has an existing account without mailbox proof, use secure mailbox-based claim with fresh credentials and revoke old sessions before joining; do not simply attach the existing session. If it already belongs to another wedding, block automatic transfer and use support resolution. GET requests do not consume invites.

### 6.7 `events` — Ceremonies

```ts
{
  weddingId: Id;
  name: string;
  description?: string;
  status: 'DRAFT' | 'SCHEDULED' | 'COMPLETED' | 'CANCELLED';
  visibility: 'ORGANIZERS_ONLY' | 'INVITED_GUESTS' | 'PUBLISHED_WEBSITE';
  localStartDate?: LocalDate;
  localEndDate?: LocalDate;
  startsAt?: Date;
  endsAt?: Date;
  location?: Location;
  dressCode?: string;
  coverAssetId?: Id;
  coordinatorMembershipId?: Id;
  createdByUserId: Id;
  revision: Int; // 0
}
```

| Index | Purpose |
|---|---|
| `{weddingId:1, localStartDate:1, startsAt:1, _id:1}` | Schedule and calendar ordering |
| `{weddingId:1, status:1, localStartDate:1}` | Upcoming events |

DRAFT may be undated; SCHEDULED requires localStartDate. If start/end instants exist they must correspond to local dates and end cannot precede start. Events may span days and overlap. Default visibility is ORGANIZERS_ONLY. An organizer explicitly selects guest-visible events in the wedding. Scheduled and completed events can be eligible for invited guests, including `INVITED_GUESTS` events when no website has been published. Draft, cancelled and organizer-only events are ineligible for new issuance. Event deletion should usually become cancellation when already invited guests are affected. A hard-delete operation detaches linked tasks, expenses, vendors, albums, guest event arrays and livestreams deliberately; if an invitation would have no valid events, require organizer resolution or revoke it. Retain historical expense labels. Media cleanup runs separately. No separate calendar collection.

### 6.8 `tasks` — Wedding tasks

```ts
{
  weddingId: Id;
  title: string;
  description?: string;
  eventId?: Id;
  assignedMembershipId?: Id;
  priority: 'LOW' | 'MEDIUM' | 'HIGH'; // MEDIUM
  status: 'PENDING' | 'IN_PROGRESS' | 'COMPLETED'; // PENDING
  dueDate?: LocalDate;
  completedAt?: Date;
  checklistTemplateKey?: string;
  checklistItemKey?: string;
  checklistDedupKey?: string;
  createdByUserId: Id;
  revision: Int;
}
```

| Index | Purpose |
|---|---|
| `{weddingId:1, status:1, dueDate:1, _id:1}` | Task board and overdue queries |
| `{weddingId:1, assignedMembershipId:1, status:1, dueDate:1}` | My tasks |
| `{weddingId:1, eventId:1}` | Event tasks and dependency lookup |
| `{weddingId:1, checklistDedupKey:1}` U, P `{checklistDedupKey:{$type:'string'}}` | One generated task per wedding, template item and event |

Completion timestamp set on transition to COMPLETED, cleared if reopened. Overdue is derived: non-completed and dueDate earlier than today's local date in wedding timezone. Missing date is not overdue. All organizers may edit tasks. When an organizer leaves, unassign their unfinished tasks; completed tasks retain historical association. Templates are code constants. Derive the deduplication key from the template identity, template item identity and event ID, using a stable no-event value for unlinked tasks. Reapplying returns the existing task for the same key. No subtasks, dependencies, comments or recurring task model.

### 6.9 `expenses` — Actual expenditure

```ts
{
  weddingId: Id;
  title: string;
  amountInPaise: Int;
  currency: 'INR';
  category: string;
  expenseDate: LocalDate;
  eventId?: Id;
  eventLabelSnapshot?: string;
  vendorId?: Id;
  vendorLabelSnapshot?: string;
  paidByMembershipId?: Id;
  paidByLabel?: string;
  paymentMethod?: 'CASH' | 'UPI' | 'CARD' | 'BANK_TRANSFER' | 'CHEQUE' | 'OTHER';
  notes?: string;
  receiptAssetId?: Id;
  createdByUserId: Id;
  revision: Int;
}
```

| Index | Purpose |
|---|---|
| `{weddingId:1, expenseDate:-1, _id:-1}` | Expense history |
| `{weddingId:1, category:1, expenseDate:-1}` | Category filters |
| `{weddingId:1, eventId:1, expenseDate:-1}` | Event spending |
| `{weddingId:1, vendorId:1, expenseDate:-1}` | Vendor spending |

Amount strictly positive, safe integer paise. No budgeting or payment schedule collections. Vendor agreed cost is not an expense. Historical labels preserve context when links are removed. `paidByLabel` allows non-organizer payers. A receipt is a private WEDDING-owned RECEIPT asset. Delete only the intended expense and detach or schedule cleanup of its exclusively owned receipt. Totals are derived from existing expenses.

### 6.10 `vendors` — Managed services

```ts
{
  weddingId: Id;
  businessName: string;
  category: string;
  contactPerson?: string;
  phone?: string;
  email?: string;
  location?: Location;
  websiteUrl?: string;
  socialUrl?: string;
  eventIds: Id[]; // []
  agreedCostInPaise?: Int;
  currency: 'INR';
  status: 'SHORTLISTED' | 'CONTACTED' | 'CONFIRMED' | 'COMPLETED' | 'CANCELLED';
  notes?: string;
  googlePlaceId?: string;
  source: 'MANUAL' | 'GOOGLE_PLACES';
  createdByUserId: Id;
  revision: Int;
}
```

| Index | Purpose |
|---|---|
| `{weddingId:1, status:1, businessName:1}` | Vendor lists |
| `{weddingId:1, category:1}` | Category filter |
| `{weddingId:1, eventIds:1}` | Event-linked vendors (multikey) |
| `{weddingId:1, googlePlaceId:1}` | Find existing shortlist references; not unique initially |

Deduplicate event IDs and ensure all belong to wedding. A Place ID can support separate service entries; warn about duplicates but do not merge automatically. Store organizer-entered management data and only provider content permitted by terms. No provider review cache, vendor accounts or marketplace collection. Vendor deletion unlinks expenses and preserves their snapshots.

### 6.11 `guests` — Invitation groups and embedded RSVP

```ts
{
  weddingId: Id;
  name: string;
  email?: string;
  normalizedEmail?: string;
  phone?: string;
  category?: string;
  familySide: 'PARTNER_ONE' | 'PARTNER_TWO' | 'MUTUAL' | 'UNSPECIFIED';
  invitedEventIds: Id[]; // [] until issuing
  maxAdditionalGuests: Int;
  notes?: string;
  invitationMessage?: string; // optional plain text, maximum 2,000 characters
  remindersOptedOutAt?: Date;
  invitationState: 'DRAFT' | 'ISSUED' | 'REVOKED'; // DRAFT
  invitationGeneration: Int; // 0, increment on rotation/revoke
  rsvp: {
    status: 'PENDING' | 'ACCEPTED' | 'DECLINED'; // PENDING
    additionalGuests: Int; // 0
    message?: string;
    respondedAt?: Date;
    source?: 'GUEST' | 'ORGANIZER';
    updatedByUserId?: Id; // organizer only
  };
  createdByUserId: Id;
  revision: Int;
}
```

| Index | Purpose |
|---|---|
| `{weddingId:1, createdAt:-1, _id:-1}` | Paginated guest list |
| `{weddingId:1, normalizedEmail:1}` | Duplicate suggestions; deliberately not unique |
| `{weddingId:1, invitationState:1, 'rsvp.status':1}` | RSVP metrics and reminders |
| `{weddingId:1, invitedEventIds:1, 'rsvp.status':1}` | Event attendance (one array index) |
| `{weddingId:1, familySide:1, category:1}` | Guest grouping |

One primary recipient represents a family/group; no per-member records. Shared email or phone is permitted. Email optional unless sending via email. Issue only when at least one eligible event exists. RSVP count is accepted: `1 + additionalGuests`; otherwise 0. PENDING/DECLINED must store zero additionalGuests. One headcount applies to all invited events. Do not store another derived attendance field. `invitationState` and `invitationGeneration` are deliberate authorization guards maintained atomically with the separate credential record, not independent editable states. This permits atomic guest RSVP updates conditioned on the same active invitation generation. Resending or rotating a link does not reset RSVP. Lowering the guest allowance below an accepted response requires an explicit resolution; do not silently truncate. Changing invited events after acceptance requires confirmation. Deleting a guest excludes it from current metrics and revokes credential access.

### 6.12 `guest_invitations` — Current personalized credential

```ts
{
  weddingId: Id;
  guestId: Id;
  credentialVersion: Int; // wedding credential version at issuance
  tokenDigest: string;
  encryptedToken: string;
  keyVersion: string;
  generation: Int;
  status: 'ISSUED' | 'REVOKED';
  issuedAt: Date;
  revokedAt?: Date;
  expiresAt?: Date; // optional retention-driven expiry
}
```

| Index | Purpose |
|---|---|
| `{tokenDigest:1}` U | Global opaque credential lookup |
| `{weddingId:1, guestId:1}` U | One current credential document per guest |

Only issued guests have a credential. Draft guests have no credential. Require its recorded wedding credential version to match the current wedding value. Regeneration replaces digest and ciphertext on the current row and increments guest generation transactionally. Both rows must match on wedding, guest and generation. Raw token is never exposed in normal listing DTOs; an authorized share operation decrypts it. AES-GCM or equivalent authenticated encryption with server-only key, random nonce and contextual authenticated data; independent digest for lookup. Check optional expiry on every access; do not TTL-delete current credentials while associated guest state remains issued. RSVP deadline is independent of link expiry. No guest credentials are organizer JWTs.

### 6.13 `wedding_websites` — Website configuration

```ts
{
  weddingId: Id;
  slug: string;
  status: 'DRAFT' | 'PUBLISHED' | 'UNPUBLISHED';
  visibility: 'PUBLIC' | 'INVITATION_ONLY'; // INVITATION_ONLY
  theme: 'ROYAL_TRADITIONAL' | 'FLORAL_ROMANCE' | 'MODERN_MINIMAL';
  customization: {
    primaryColor?: string;
    fontKey?: string;
    heroAssetId?: Id;
    welcomeMessage?: string;
    coupleIntroduction?: string;
    sections: {
      countdown: boolean;
      events: boolean;
      introduction: boolean;
      rsvp: boolean;
      gallery: boolean;
      livestream: boolean;
      contact: boolean;
    };
    publicContact?: { name?: string; phone?: string; email?: string };
  };
  publishedAt?: Date;
  revision: Int;
}
```

| Index | Purpose |
|---|---|
| `{weddingId:1}` U | One website per wedding |
| `{slug:1}` U | Global unique URL, including drafts |

Reserve normalized slug when creating website; names plus date when available; on duplicate key retry suffix generation. Keep slug stable after publication by default. Changes to published configuration take effect after explicit save/publish action; no independent page version history in V1. A preview is authenticated and can show draft changes locally; no public draft access. Public event data is selected from event visibility, not copied into this document. Public visitors only see explicitly published fields and PUBLISHED_WEBSITE events. Invitation-only view additionally filters invited guest content. Public contact is opt-in, not extracted from organizer account records. Do not embed the shared gallery token or personalized invitation token in public website config or markup.

### 6.14 `albums` — Gallery organization

```ts
{
  weddingId: Id;
  name: string;
  description?: string;
  eventId?: Id;
  coverAssetId?: Id;
  guestVisible: boolean; // false until enabled
  guestUploadsEnabled: boolean; // false
  lifecycle: 'ACTIVE' | 'DELETING';
  createdByUserId: Id;
  revision: Int;
}
```

| Index | Purpose |
|---|---|
| `{weddingId:1, lifecycle:1, createdAt:-1, _id:-1}` | Album list |
| `{weddingId:1, eventId:1}` | Event album association |

Only active albums with guestVisible enabled are available using the gallery token. Upload requires both wedding and album permission. Cover asset must be an available photo in that album. Album count and photo count are derived from media metadata; quota counters are separate. Mark DELETING before asynchronous R2 cleanup; do not delete album row until dependent assets are resolved.

### 6.15 `media_assets` — Unified file metadata

```ts
{
  ownerType: 'WEDDING' | 'USER';
  weddingId?: Id; // required for WEDDING; prohibited for USER
  ownerUserId?: Id; // required for USER; prohibited for WEDDING
  purpose: 'GALLERY_PHOTO' | 'WEDDING_COVER' | 'COUPLE_PHOTO' |
           'EVENT_COVER' | 'WEBSITE_HERO' | 'RECEIPT' | 'PROFILE';
  albumId?: Id; // required only for GALLERY_PHOTO
  source: 'ORGANIZER' | 'GUEST';
  uploadedByUserId?: Id;
  originalFilename?: string; // sanitized; never used as storage key
  status: 'UPLOADING' | 'PROCESSING' | 'AVAILABLE' | 'FAILED' | 'DELETING';
  upload: {
    stagingKey: string;
    expectedBytes: Int;
    declaredContentType: string;
    expiresAt: Date;
    generation: Int;
    galleryGeneration?: Int; // guest authorization snapshot
  };
  variants: {
    original?: { key: string; bytes: Int; contentType: string; width?: Int; height?: Int };
    thumbnail?: { key: string; bytes: Int; contentType: string; width: Int; height: Int };
  };
  quota: {
    reservedBytes: Int;
    accountedBytes: Int;
    photoSlotReserved: boolean;
    photoSlotAccounted: boolean;
  };
  availableAt?: Date;
  failureCode?: string;
  deleteRequestedAt?: Date;
  cleanupAfter?: Date;
  revision: Int;
}
```

| Index | Purpose |
|---|---|
| `{weddingId:1, albumId:1, status:1, createdAt:-1, _id:-1}` | Cursor-paginated album photos |
| `{weddingId:1, purpose:1, status:1}` | Tenant media lookup and quota reconciliation |
| `{weddingId:1, purpose:1, cleanupAfter:1}` | Bounded cleanup during website cover replacement |
| `{ownerUserId:1, purpose:1, status:1}` | User profile assets |
| `{'upload.stagingKey':1}` U | Unique staging objects |
| `{status:1, cleanupAfter:1}` | Cleanup worker eligibility |

Owner/purpose constraints: USER assets are PROFILE only, organizer source, no wedding or album; WEDDING assets require weddingId and may not have ownerUserId. GUEST uploads are gallery photos only, with albumId and gallery generation. All references checked in owning scope. Receipts may initially be supported image types only (PDF receipt support can be explicitly added with safe validation and delivery). Storage keys generated server-side with asset ID and upload generation; final objects immutable to clients. R2 contains the bytes, MongoDB contains metadata. No stored presigned URLs, no binary media, no manual approval status. AVAILABLE means technically validated and processed; guest visibility still depends on album and wedding policy. Invalid content and failed uploads are cleaned up. No TTL on asset rows because external R2 objects and byte accounting must be resolved first.

### 6.16 `gallery_access_links` — One shared gallery credential

```ts
{
  weddingId: Id;
  credentialVersion: Int; // wedding credential version at issuance
  tokenDigest: string;
  encryptedToken: string;
  keyVersion: string;
  generation: Int;
  status: 'ACTIVE' | 'REVOKED';
  issuedAt: Date;
  revokedAt?: Date;
  expiresAt?: Date;
}
```

| Index | Purpose |
|---|---|
| `{weddingId:1}` U | One current shared link per wedding |
| `{tokenDigest:1}` U | Guest gallery credential lookup |

One shared link/QR can authorize viewing and uploads depending on current wedding/album settings. Rotation replaces token and increments generation; previous QR stops granting new access. Technical upload validation is mandatory; manual approval is excluded. Guest media jobs recheck current gallery generation and upload permissions before publishing. Gallery access does not grant invitation/RSVP access. Previously minted R2 signed URLs expire independently. No TTL on current link rows.

### 6.17 `livestreams` — External YouTube configuration

```ts
{
  weddingId: Id;
  eventId: Id;
  title: string;
  description?: string;
  youtubeVideoId: string;
  mode: 'LIVE' | 'RECORDING';
  scheduledAt?: Date;
  enabled: boolean; // false
  visibility: 'INVITED_GUESTS' | 'PUBLISHED_WEBSITE';
  createdByUserId: Id;
  revision: Int;
}
```

| Index | Purpose |
|---|---|
| `{weddingId:1, eventId:1}` U | One stream configuration per event |
| `{weddingId:1, enabled:1, scheduledAt:1}` | Guest-facing schedule |

Parse allowlisted YouTube URLs into video IDs; generate embed URL in presentation layer. No arbitrary iframe HTML. Stream visibility cannot exceed the event's permitted visibility. Recording replaces stream reference after event. Actual availability/playback privacy is controlled by YouTube.

### 6.18 `email_campaigns` — Bulk sending request

```ts
{
  weddingId: Id;
  type: 'GUEST_INVITATION' | 'RSVP_REMINDER';
  requestedByUserId: Id;
  requestKey: string; // caller-supplied idempotency key, validated
  requestFingerprint: string; // canonical selection/type hash
  status: 'BUILDING' | 'READY' | 'RUNNING' | 'COMPLETED' | 'PARTIAL' | 'CANCELLED';
  selectedGuestIds: Id[]; // bounded by wedding guest limit, immutable after creation
  recipientConfirmation?: {recipientEmail: string; invitationGeneration: Int};
  reviewedRecipients?: Record<string, {recipientEmail: string; invitationGeneration: Int}>;
  expectedDeliveryCount: Int;
  buildCursor: Int; // resumable materialization progress
  completedAt?: Date;
  purgeAt?: Date;
}
```

| Index | Purpose |
|---|---|
| `{weddingId:1, requestKey:1}` U | Idempotent campaign creation |
| `{weddingId:1, createdAt:-1}` | Campaign history |
| `{status:1, updatedAt:1}` | Recover interrupted campaign construction |
| `{purgeAt:1}` TTL | Terminal history cleanup after dependents resolved |

Create a bounded selection snapshot. Duplicate request key with different fingerprint is a conflict. Build delivery documents and batch jobs in small transactions, advancing buildCursor atomically. Processor may send only READY/RUNNING campaigns. A construction crash is recoverable without duplicate rows. Exclude invalid, opted-out or ineligible recipients and record skipped outcomes; expectedDeliveryCount represents the selection, including skips. Completion totals derive from delivery rows, not manually incremented counters. A user retry action resumes the existing campaign; intentional resend creates a new request. No scheduled automatic RSVP reminders.

Individual confirmation pins the email address and credential generation through delivery construction. Under the wedding mutation lock, campaign creation checks outstanding builds and delivery history for the same guest, address, and generation. Invitations require explicit resend after a successful attempt. Manual reminders can be sent again 24 hours after the previous provider acceptance. The checks reuse tenant-scoped campaign and delivery records.

### 6.19 `email_deliveries` — Recipient outcomes

```ts
{
  scope: 'WEDDING' | 'ACCOUNT';
  weddingId?: Id; // required for WEDDING
  userId?: Id; // required for ACCOUNT
  campaignId?: Id;
  batchJobId?: Id;
  guestId?: Id;
  organizerInvitationId?: Id;
  purpose: 'PASSWORD_RESET' | 'ORGANIZER_INVITATION' |
           'GUEST_INVITATION' | 'RSVP_REMINDER';
  recipientEmail: string;
  dedupeKey: string; // one intended logical delivery
  credentialGeneration?: Int;
  encryptedPayload?: string; // immutable rendered payload or safe template snapshot
  payloadKeyVersion?: string;
  status: 'PENDING' | 'SENDING' | 'ACCEPTED' | 'DELIVERED' |
          'BOUNCED' | 'FAILED' | 'SKIPPED' | 'UNKNOWN';
  providerEmailId?: string;
  acceptedAt?: Date;
  deliveredAt?: Date;
  bouncedAt?: Date;
  lastProviderEventAt?: Date;
  failureCode?: string;
  purgeAt?: Date;
}
```

| Index | Purpose |
|---|---|
| `{dedupeKey:1}` U | Prevent duplicate logical delivery creation |
| `{providerEmailId:1}` U, P `{providerEmailId:{$type:'string'}}` | Webhook correlation; omit until known |
| `{weddingId:1, campaignId:1, status:1}` | Campaign progress |
| `{weddingId:1, guestId:1, createdAt:-1}` | Invitation history |
| `{purgeAt:1}` TTL | Retention cleanup after reconciliation |

ACCOUNT scope is for global password recovery and is never exposed to wedding endpoints. RSVP confirmation emails are deferred from Milestone 3. Delivery payload snapshots may contain sensitive guest information or tokens: encrypt, minimize and remove after the retry/reconciliation window. Before first dispatch, verify current credential generation, RSVP reminder eligibility, wedding suspension and quotas. An email already accepted by Resend cannot reliably be recalled. Manual WhatsApp sharing is not recorded as email delivery. Provider acceptance is not equivalent to delivery. `UNKNOWN` denotes an ambiguous send outcome and requires reconciliation rather than blind retries. Do not overwrite a terminal provider outcome with an older webhook event. Preserve both delivery/bounce timestamps when useful; suppress further optional email to permanently bounced addresses until corrected.

### 6.20 `jobs` — Bounded persistent processor

```ts
{
  scope: 'WEDDING' | 'ACCOUNT' | 'SYSTEM';
  weddingId?: Id;
  userId?: Id;
  type: 'EMAIL_BATCH' | 'MEDIA_PROCESS' | 'MEDIA_CLEANUP' | 'WEDDING_DELETE' | 'ACCOUNT_DELETE';
  dedupeKey: string;
  status: 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED' | 'CANCELLED' | 'NEEDS_REVIEW';
  payload: EmailBatchPayload | MediaPayload | DeletionPayload;
  attemptCount: Int; // 0
  maxAttempts: Int; // 3 initial default
  nextAttemptAt: Date;
  leaseOwner?: string;
  leaseUntil?: Date;
  leaseGeneration: Int; // fencing token
  firstDispatchAt?: Date;
  providerIdempotencyKey?: string;
  dispatchState?: 'NOT_STARTED' | 'ATTEMPTED' | 'CONFIRMED' | 'UNKNOWN';
  quotaReservedAt?: Date;
  finishedAt?: Date;
  lastErrorCode?: string;
  purgeAt?: Date;
}

type EmailBatchPayload = {
  campaignId?: Id;
  deliveryIds: Id[]; // ordered, 1–25 initially; immutable once dispatched
  payloadFingerprint?: string;
};
type MediaPayload = { assetId: Id; uploadGeneration: Int };
type DeletionPayload = { targetId: Id; phase: string; cursor?: Id };
```

| Index | Purpose |
|---|---|
| `{dedupeKey:1}` U | Idempotent job creation |
| `{status:1, nextAttemptAt:1, _id:1}` | Claim pending jobs |
| `{status:1, leaseUntil:1}` | Recover expired leases |
| `{weddingId:1, type:1, createdAt:-1}` | Wedding job operations and cleanup |
| `{purgeAt:1}` TTL | Terminal job cleanup only |

Payload is a discriminated schema per type, not arbitrary executable data. The API persists jobs before returning 202. Next.js after(), secured continue action and Vercel Cron invoke the same bounded processor. Claim atomically and update completion only with matching lease owner/generation. An expired lease is not proof that an external request failed; use provider idempotency and reconciliation. Do not hold a database transaction open during provider or R2 calls. Deletion jobs use checkpointed phases rather than embedding unbounded record IDs. Never TTL-delete pending or uncertain jobs. Global jobs are internal only.

### 6.21 `rate_limits` — Shared atomic quota counters

```ts
{
  _id: string; // HMAC of operation, normalized scope and fixed-window start
  count: Int;
  expiresAt: Date;
}
```

| Index | Purpose |
|---|---|
| Implicit `_id` uniqueness | One counter per operation, scope and fixed window |
| `{expiresAt:1}` TTL | Remove obsolete windows |

Use for signup/login/recovery, guest token requests/uploads, vendor searches, email sending limits and other abuse-sensitive operations. Scope by account, wedding, guest credential digest or appropriately derived IP key and operation. The service computes window identity and quota limit, not the client. Use a conditional atomic increment, with duplicate-key race handling on initial creation. Enforce both per-wedding and global email quota with a transaction for coupled counters. Reserve actual recipient count, not batch request count. Record each delivery reservation atomically to avoid double reservation on retries. Account-only password recovery stores `quotaWindowStart` on its existing delivery row and reuses it for retries in the same UTC day. Existing rows without the optional field reserve against the current window on their next eligible attempt. Keep uncertain sends conservative when reconciling with provider quota windows. TTL deletion lag never extends a quota window. Fixed-window limits permit bursts at boundaries; choose additional short windows where necessary.

### 6.22 `provider_webhook_events` — Deduplication and reconciliation

```ts
{
  provider: 'RESEND';
  providerEventId: string;
  providerEmailId?: string;
  eventType: string;
  occurredAt: Date;
  receivedAt: Date;
  status: 'PENDING' | 'APPLIED' | 'IGNORED';
  deliveryId?: Id;
  weddingId?: Id; // resolved only when delivery is tenant-owned
  purgeAt?: Date;
}
```

| Index | Purpose |
|---|---|
| `{provider:1, providerEventId:1}` U | Deduplicate signature-verified webhook |
| `{status:1, receivedAt:1}` | Reconcile unmatched pending events |
| `{provider:1, providerEmailId:1}` | Match delivery after API acknowledgment |
| `{purgeAt:1}` TTL | Expire processed deduplication records |

Verify webhook signature over original request body before persistence. Store minimal normalized fields, not full raw payload containing private content. Delivery update and applied marker commit together. A webhook may arrive before provider ID is persisted; retain PENDING until reconciliation rather than silently dropping it. Replays cannot regress delivery state. Webhook IDs must come from authenticated provider data, not arbitrary request headers accepted without verification.

### 6.23 `abuse_reports` — Minimal internal support records

```ts
{
  weddingId?: Id;
  assetId?: Id;
  reporterUserId?: Id;
  category: 'UNWANTED_PHOTO' | 'SPAM' | 'PRIVACY' | 'OTHER';
  description: string;
  contactEmail?: string;
  status: 'OPEN' | 'RESOLVED' | 'DISMISSED';
  resolvedByUserId?: Id;
  resolvedAt?: Date;
  resolutionCode?: string;
  purgeAt?: Date;
}
```

| Index | Purpose |
|---|---|
| `{status:1, createdAt:1}` | Internal operator queue |
| `{weddingId:1, createdAt:-1}` | Tenant-specific investigation |
| `{purgeAt:1}` TTL | Resolved report retention |

Guest reports are rate-limited and target only assets accessible through a valid scoped credential. Global support reports may omit weddingId. Platform operators are separate from wedding Admins. No guest identity accounts or user-facing activity log are added. Reports are not a manual photo approval workflow; organizers can immediately remove unwanted photos or disable sharing.

## 7. Tenant isolation and authorization

### 7.1 Trusted access context

```ts
type OrganizerContext = {
  userId: ObjectId;
  sessionId: ObjectId;
  weddingId: ObjectId;
  membershipId: ObjectId;
  role: 'ADMIN' | 'MANAGER';
};
```

Construct this context only after validating JWT, account, active session, active membership and wedding lifecycle. Wedding creation/onboarding uses a global authenticated context until membership exists. Guest context is separate and limited to a valid invitation or gallery token. Internal operator context is not a wedding Admin role. All database operations, including SSR service reads, use the same access rules.

```ts
// Correct: tenant scope comes from the authorized context.
const task = await Task.findOne({ _id: taskId, weddingId: ctx.weddingId });
// Never trust req.body.weddingId or query a tenant object by ID alone.
```

Tenant filters apply to finds, updates, deletes, aggregates, distinct/count operations, bulk writes, and foreign-reference validation. Validate event/vendor/album/member IDs within the tenant before linking. For aggregation joins, require both ID and weddingId equality. Avoid unrestricted `populate()` for tenant relationships; where used, add tenant conditions and explicit projections. Repositories accept typed context rather than arbitrary filter objects. Guest APIs return narrow guest DTOs, never organizer documents. Operator-only queries are separate and restricted.

### 7.2 Revocation and concurrent access

Every new authorized operation reads current membership or guest credential state; do not rely on stale role claims. An already executing request may overlap revocation. For sensitive writes, use transaction guards or compare-and-swap on the authoritative generation. Guest RSVP writes condition on invitation generation and state; gallery upload publication validates the current access generation and album policy in the final transaction. Workspace suspension and deletion block new operations and processors. Suspension increments the dedicated credential version alongside the access guard. Require the current credential version on organizer invitations, guest invitation credentials, and gallery credentials at every use, share, send, and finalization boundary. A stale link is revoked for access and current attendance aggregates even before any cleanup. Workers verify current lifecycle, credential version where applicable, and the lease before committing. Restoration keeps the incremented version and requires explicit reissue or rotation. Ordinary in-flight reads and previously issued signed URLs cannot be recalled retroactively; short expiries and no shared caching limit exposure.

### 7.3 Mongoose implementation conventions

```ts
// Illustrative extract; not the complete model implementation.
const taskSchema = new Schema({
  weddingId: { type: Schema.Types.ObjectId, required: true, immutable: true },
  title: { type: String, required: true, trim: true, maxlength: 120 },
  status: { type: String, enum: ['PENDING', 'IN_PROGRESS', 'COMPLETED'], default: 'PENDING', required: true },
  dueDate: { type: String }, // shared LocalDate validator must be applied
  revision: { type: Number, default: 0, min: 0 }
}, { collection: 'tasks', timestamps: true, strict: 'throw', autoIndex: false });

taskSchema.index({ weddingId: 1, status: 1, dueDate: 1, _id: 1 });
```

Use reusable Zod DTO schemas and reusable embedded Mongoose schemas. Mongoose `unique` defines a database index, not a validator. Ensure indexes exist before accepting writes. Use `runValidators: true` on controlled updates; it does not guarantee all cross-field or cross-document invariants, so services must enforce those. Do not spread request bodies into filters or update operators. Use explicit update fields. Where revisions are required, match expected revision and increment on success; return conflict on mismatch. For `save()` workflows Mongoose optimisticConcurrency may be used consistently instead, but do not mix it with a separate revision without defining both semantics. Cache connections per warm runtime instance and reuse compiled models to avoid hot-reload overwrite errors. No production `syncIndexes()` on request paths.

## 8. Critical consistency workflows

### 8.1 Create wedding and accept organizer invitations

```mermaid
sequenceDiagram
    participant A as Authenticated user
    participant S as Wedding service
    participant D as MongoDB transaction
    A->>S: Create wedding
    S->>D: Insert wedding and first ADMIN membership
    D-->>S: Commit or active-membership conflict
    S-->>A: Created or 409
    A->>S: Accept emailed organizer invite
    S->>D: Validate invite, account, tenant and guard
    S->>D: Insert active membership and consume token
    D-->>S: Commit or conflict
```

These are alternative operations: a user who already created a wedding cannot subsequently join another while active. The unique partial membership index is the final defense against concurrent create/join. Invite acceptance checks expiry and recipient identity, serializes against membership changes, and consumes only a valid pending token in the same transaction. For unverified existing accounts, mailbox proof must establish fresh credentials and revoke old sessions before granting membership. Avoid automatically taking over an unrelated active wedding. An invite GET cannot create membership.

### 8.2 Last Admin protection

All operations changing membership role/status must first conditionally update the same `weddings.membershipVersion` inside their transaction. Then count active Admins and active members, validate proposed changes and commit. If two Admins attempt to demote/remove themselves concurrently, both compete on the same wedding document; retry after conflict and reject the second operation if it would remove the final Admin. Mere count-then-write without a shared write guard is insufficient. Restrict removal/demotion of Admins to authorized Admin actions and protect workspace deletion with reauthentication. An inactive membership cannot authorize new writes.

### 8.3 Guest invitation and RSVP

1. Validate tenant, guest and eligible invited events.
2. Generate a random invitation token; persist digest and encrypted shareable copy.
3. In a transaction, create/update current invitation and set guest invitationState/generation.
4. For a guest response, resolve credential by digest and check expiry, wedding lifecycle, RSVP deadline, invited events and allowance.
5. Conditionally update guest by weddingId, guestId, issued state, generation and revision (plus allowance). Replace RSVP entirely; do not increment counters.
6. For policy changes requiring strict serialization (deadline, event eligibility, suspension), coordinate with the wedding accessVersion guard in the write transaction. Policy updates also write that guard. Guest response reads must be refreshed if a transaction conflicts.
7. Return derived attendance. Revocation/rotation transaction updates both credential and guest generation. A stale link cannot overwrite a newer invitation response.

For normal RSVP responses the embedded object is atomic; use transactions when related policy or invitation state must also change. Manual organizer override may bypass RSVP deadline but never tenant boundaries or companion allowance. Event edits and guest event-array edits must revalidate eligibility. Cancelled events are excluded from active event attendance views; historical wedding-group attendance remains available until guest revocation/deletion.

### 8.4 Expense integrity

Store amount in paise; use `Number.isSafeInteger` on input and calculated values. Use decimal string parsing for rupees in the API/UI, not `parseFloat(amount) * 100`. Example: ₹12,345.67 becomes 1,234,567 paise. Reject negative/zero values, invalid scale and overflow. Totals use `$sum` on tenant expenses. Do not add `vendors.agreedCostInPaise` to expense totals. Vendor or event deletion unlinks affected expense references and preserves human-readable snapshots; never cascade-delete financial records.

### 8.5 Direct media upload and quota consistency

```mermaid
sequenceDiagram
    actor B as Browser
    participant A as Next.js API
    participant D as MongoDB
    participant R as R2
    B->>A: Request upload (declared size/type)
    A->>D: Transaction: reserve quota + create UPLOADING asset
    A-->>B: Short-lived staging PUT URL
    B->>R: Upload to staging key
    B->>A: Finalize asset
    A->>D: Claim PROCESSING job
    A->>R: Read bounded bytes and validate/decode
    A->>R: Write immutable validated final variants
    A->>D: Transaction: available + transfer quota
    A-->>B: Available / processing status
    A->>R: Remove staging object after safe expiry
```

- Reserve worst-case bounded original plus thumbnail bytes and one photo slot where applicable, using a conditional write on the wedding root and asset insertion in one transaction. USER-owned profile uploads use a small per-user bound and rate counter; no unlimited profile assets.
- Presigned staging URL is short-lived. R2 PUT is not trusted to enforce declared size by itself. Verify actual size before reading; enforce streaming byte limit, format signature, decode/dimension/pixel limits and Sharp runtime limits. Reject malformed files and remove unwanted metadata. Limit temporary staging bytes via authorization quotas and cleanup; presigned uploads can still exceed declared bytes until detected.
- Finalize idempotently using asset ID, upload generation and lease. Validate the actual bytes used to produce final variants; never publish a mutable staging object. Write final variants with server-generated, attempt-specific immutable keys; only a winning database commit makes them accessible. Clean unused attempt keys.
- Before final commit, verify wedding lifecycle, album status and guest upload access. Serialize policy changes on the wedding access guard and album revision if required; check matching processing lease. Adjust reserved bytes to actual stored variant bytes and transition UPLOADING/PROCESSING to AVAILABLE exactly once. If actual bytes exceed reservation, acquire remaining quota atomically or fail safely.
- If a function crashes after R2 write but before DB commit, retry deterministically or clean unreferenced final keys. If it crashes after DB commit, return existing result on retry. Preserve asset row and cleanup intent until storage and counters reconcile.
- Guest galleries list only AVAILABLE photos in permitted active albums. Mint short-lived GET URLs only after fresh authorization. Images on public websites are explicitly published through an authorized delivery path; receipts never become public. No manual moderation or guest video hosting.

### 8.6 Email batch processing

```mermaid
flowchart TD
    A[Create campaign] --> B[Persist recipient records and batches]
    B --> C[Claim eligible job and lease]
    C --> D{Eligible recipients and quota?}
    D -->|No| E[Skip or defer without dispatch]
    D -->|Yes| F[Freeze ordered payload and idempotency key]
    F --> G[Resend Batch API]
    G --> H{Outcome}
    H -->|Accepted| I[Store provider IDs and acceptance]
    H -->|Retryable definite failure| J[Schedule retry]
    H -->|Uncertain| K[Replay identical batch within provider window or reconcile]
    H -->|Permanent failure| L[Mark failure]
    I --> M[Apply signed delivery webhooks]
    K --> N[Needs review if unreconciled]
```

Phase 0 uses a dedicated `password_reset_deliveries` worker and legacy recovery webhook rows. Before enabling organizer email, add shared collections using an additive migration. Keep the legacy recovery processor and webhook matching active until outstanding rows finish or are reconciled. Preserve provider IDs, idempotency keys, leases, and event deduplication. Avoid migrating in-flight sends or running two send processors for the same delivery.

Use stable request and delivery keys; persist immutable payload and provider idempotency key before first dispatch. Preflight filters may change batch membership only before first dispatch, and the final payload is then frozen. A retry after an uncertain provider outcome must use the exact original payload and key. If a revoked credential or opted-out recipient is discovered after dispatch uncertainty, do not blindly resend; reconcile and require explicit resolution. Resend's batch idempotency retention is documented as 24 hours [6]; after the applicable window, unresolved requests must not be automatically resent because duplication is possible. Exact provider result handling and partial-acceptance behavior must be tested against the selected SDK. Record provider IDs and per-recipient statuses; distinguish accepted from delivered. Job retries use bounded backoff, retry-after when provided and quota windows. A batch of 25 is a proposed default, not a provider quota exemption.

MongoDB transactions protect related delivery/job state but cannot create an exactly-once transaction with an external email provider. The design offers durable intent, deduplication within supported boundaries and explicit handling of uncertain outcomes. No persistent worker process or dedicated queue infrastructure is required. Vercel scheduling frequency and Resend allowance remain deployment constraints.

## 9. Index strategy and query patterns

### 9.1 Core index examples

```js
// Apply through an explicit migration/index script before production writes.
db.users.createIndex({ normalizedEmail: 1 }, { unique: true, name: 'uq_users_email' });
db.wedding_memberships.createIndex({ userId: 1 }, {
  unique: true, partialFilterExpression: { status: 'ACTIVE' }, name: 'uq_one_active_membership'
});
db.wedding_websites.createIndex({ slug: 1 }, { unique: true, name: 'uq_website_slug' });
db.sessions.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0, name: 'ttl_sessions' });
db.jobs.createIndex({ status: 1, nextAttemptAt: 1, _id: 1 }, { name: 'ix_jobs_claim' });
db.media_assets.createIndex({ weddingId: 1, albumId: 1, status: 1, createdAt: -1, _id: -1 }, { name: 'ix_album_photos' });
```

Index names are illustrative; use consistent stable names. MongoDB partial unique indexes enforce uniqueness only for matching documents [1]. TTL indexes are single-field indexes and expiration cleanup is asynchronous [2]. Do not use TTL as an authorization mechanism. Use partial indexes for optional unique values to avoid unintended null collisions. Array indexes on eventIds are multikey; avoid compound indexes involving two independently array-valued fields. Limit index count, especially on free Atlas where indexes consume storage. Query patterns guide compound order; inspect `explain('executionStats')` using representative data.

### 9.2 Access patterns

| Query | Filter / ordering |
|---|---|
| Resolve organizer workspace | userId + ACTIVE membership |
| Upcoming ceremonies | weddingId + SCHEDULED + localStartDate range |
| Overdue tasks | weddingId + incomplete status + dueDate < local today |
| My tasks | weddingId + assignedMembershipId + status |
| Expense list | weddingId + optional category/event/vendor + expenseDate descending |
| Pending invitations | weddingId + ISSUED + RSVP PENDING |
| Event headcount | weddingId + ISSUED + invitedEventIds contains event + ACCEPTED |
| Public website | unique slug + PUBLISHED; verify visibility and wedding lifecycle |
| Gallery page | weddingId + albumId + AVAILABLE + cursor |
| Claim job | status PENDING + nextAttemptAt <= now, ordered by eligibility |
| Recover job | PROCESSING + leaseUntil <= now |

Use offset pagination for small organizer lists with a maximum page size, cursor pagination for photo galleries and large histories. Cursor encodes stable sort value and `_id` tie-breaker; validate and scope to current query. For name search use escaped bounded prefix matching or simple filtering initially, not raw user regex. Do not add Atlas Search or a separate search engine until needed. Search/export operations must respect quotas, projection and tenant boundaries.

### 9.3 Dashboard aggregation

Dashboard and calendar are read views, not physical collections. Perform bounded tenant-scoped queries/aggregations. Example guest summary:

```js
db.guests.aggregate([
  { $match: { weddingId: authorizedWeddingId, invitationState: 'ISSUED' } },
  { $group: {
    _id: null,
    issued: { $sum: 1 },
    accepted: { $sum: { $cond: [{ $eq: ['$rsvp.status', 'ACCEPTED'] }, 1, 0] } },
    declined: { $sum: { $cond: [{ $eq: ['$rsvp.status', 'DECLINED'] }, 1, 0] } },
    attendees: { $sum: { $cond: [
      { $eq: ['$rsvp.status', 'ACCEPTED'] },
      { $add: [1, '$rsvp.additionalGuests'] }, 0
    ] } }
  } }
]);
```

`authorizedWeddingId` is an actual BSON ObjectId derived from context, not a string supplied by a client. Pending = issued − accepted − declined; response rate = (accepted + declined) / issued, with empty-state handling. Expired optional invitations must be treated consistently with active invitation policy: scheduled reconciliation sets guest state REVOKED, while access independently checks expiry; any metric that promises currently valid invitations must additionally filter credential expiry. Draft and revoked groups are excluded from issued invitation metrics; total guest records may be displayed separately. Per-event totals apply same group response to every associated eligible event. Sum expenses in paise; divide by 100 only for display. Task progress is completed / total; no artificial readiness score. Calendar merges event and task dates. No duplicated statistics collection is required.

## 10. Transactions, atomic operations and concurrency

| Operation | Consistency mechanism |
|---|---|
| Wedding creation | Transaction + unique active membership |
| Join wedding | Transaction; consume invite + insert membership + shared guard |
| Remove/demote/leave | Shared wedding membership guard + transaction |
| Refresh session | Atomic compare-and-swap, generation and digest checks |
| Password reset / claim | Transaction; consume token, change hash/version, revoke sessions |
| Guest invite issue/rotation | Transaction; update credential and guest generation |
| RSVP update | Conditional atomic guest update; transaction for strict related policy guard |
| Task or expense update | Atomic write, optional expected revision |
| Media reserve/finalize | Transaction; conditional quota update + asset state |
| Campaign construction | Bounded transactions, stable request/delivery keys |
| Claim job | Atomic findOneAndUpdate with lease generation |
| Job result | Conditional completion plus coupled delivery updates in transaction |
| Apply webhook | Transaction; dedupe event + update delivery |
| Delete tenant / R2 objects | Checkpointed saga with compensating cleanup |

MongoDB single-document writes are atomic [3]; multi-document transactions incur additional overhead and should protect explicit invariants rather than wrap every read/write. Pass the same session to all operations in a transaction. Avoid Promise.all inside Mongoose transaction callbacks; keep them short and retry-safe. Do not send emails or upload files inside transaction callbacks because transaction retry could repeat external effects. Retry transient transaction conflicts and handle unknown commit outcomes through driver mechanisms; never treat duplicate-key conflicts as generic success without checking intended state. Use majority acknowledgment where supported for critical writes. Validate transaction behavior on the selected Atlas tier and isolated replica-set integration environment.

## 11. Data lifecycle, retention and deletion

### 11.1 Record dependency policy

| Deletion / change | Required handling |
|---|---|
| Manager removed | Revoke access; unassign unfinished tasks; preserve historical contributions |
| User account removed | Revoke sessions, resolve membership/admin invariant, remove profile, pseudonymize historical actor data as needed |
| Event cancelled | Preserve historical records; prevent new invitations to cancelled event; notify organizers through UI state |
| Event hard-deleted | Unlink related task/expense/vendor/guest/album references; retain financial labels; resolve orphan livestream and cover |
| Vendor removed | Unlink expense references, preserve vendor labels and actual spend |
| Guest removed | Revoke personalized credential and exclude attendance; cancel unsent eligible delivery intents |
| Invitation regenerated | Rotate token/generation; preserve RSVP |
| Album removed | Mark DELETING, block guest access/uploads, remove assets through cleanup jobs |
| Asset removed | Block new downloads, detach references, delete R2 objects, reconcile counters exactly once |
| Website unpublished | Remove public access; invalidate any permitted cache; retain configuration |
| Wedding completed | Preserve access subject to retention and settings; no automatic data destruction |
| Wedding deleted | Mark DELETING first, revoke all guest/organizer access, stop jobs and run checkpointed cleanup |

For hard deletion of parent records with linked children, perform small bounded transactions when safe. Serialize new links against parent lifecycle or use a transitional state; do not rely on a pre-delete count alone. Prefer cancellation over hard deletion for published/invited events. All cleanup queries retain tenant scope.

### 11.2 Wedding deletion phases

1. Admin reauthenticates and explicitly confirms. Mark root DELETING and increment accessVersion; create durable deletion job atomically.
2. Revoke guest and gallery access, unpublish website, disable outbound email and upload initiation. Existing external emails and signed URLs cannot be recalled.
3. Cancel unsent jobs, coordinate processing leases, wait for or reconcile in-flight external operations. Do not allow newly completed assets to publish.
4. Iterate media assets in bounded pages. Delete staged/final R2 objects idempotently (including attempt keys), then adjust accounting and delete metadata. Allow staging URLs to expire or apply lifecycle cleanup so late uploads do not survive unnoticed.
5. Delete tenant-owned planning and operational records in bounded batches; preserve only legally/operationally justified minimal records for documented retention.
6. End memberships and release one-active-membership constraint. Remove the wedding root after all dependent cleanup completes. Global user accounts remain unless separately deleted.
7. Retain a minimal deletion result or support record if needed, without private wedding data. Retry incomplete phases from job checkpoint.

TTL cannot implement cross-collection or R2 cascade deletion. Use application jobs and storage lifecycle rules. If protected provider copies exist, document their retention separately. Deleted data must not become accessible after a restore.

The lifecycle worker claims due jobs by `nextAt` and processes up to eight bounded phases within eight seconds of a scheduled invocation. Each phase handles up to 40 records. A transaction verifies the lease and commits the scoped changes with their checkpoint, or removes the parent and job together in the final phase. Waiting phases yield to other work. Failed phases retain their checkpoint and record optional attempt and error metadata with capped retry backoff. Existing job rows require no backfill. A commit interrupted by a deadline is reconciled through the persisted checkpoint or the next eligible lease.

### 11.3 Retention defaults (proposed, not launch policy)

| Record | Proposed policy |
|---|---|
| Access JWT | 15 minutes; not stored as raw token |
| Refresh session | 7 days absolute; TTL cleanup |
| Password reset token | 15 minutes; TTL cleanup |
| Organizer invitation | 7 days validity; terminal history 30 days |
| Guest and gallery links | Until revoked or configured wedding retention expiry |
| Unfinished upload | Short authorization expiry; cleanup after expiry plus safety margin |
| Completed/failed jobs | 30 days after reconciliation; no TTL while unresolved |
| Email payload | Remove promptly after send/reconciliation need ends |
| Email delivery metadata | 30–90 days proposed; review support needs |
| Webhook dedupe record | 30 days proposed, subject to provider replay requirements |
| Rate counter | Window end plus short cleanup buffer |
| Completed wedding/media | Configurable; final policy before project completion |
| Provider-managed copies, if retained | Document the applicable retention separately from application deletion |

Set `purgeAt` only when a record is safe to remove and no active references or reconciliation requirements remain. Token expiry always checked directly. Confirm legal obligations and retention commitments before storing actual wedding data.

## 12. Database deployment and migrations

### 12.1 Environments

| Environment | Database strategy |
|---|---|
| Local development | Existing Atlas database, credentials and connection configuration shared with the deployed application. Use read-only queries for routine inspection. |
| Automated tests and destructive rehearsals | Existing isolated replica-set fixtures with explicit test-only targets and disposable data. |
| Deployed application | Same Atlas database with the deployed application's scoped runtime credentials. |

Treat the shared Atlas data as production data. Keep the existing Atlas URI server-only. Normal local actions use the configured credential and can write to shared data. Local startup omits explicit and automatic collection and index creation on shared Atlas. Tests and destructive rehearsals must reject the shared target before connecting and must never fall back to credentials from `.env`. Verify that local startup cannot automatically create collections or indexes on the shared target. Automated runs keep email, storage and secrets isolated from the configured live providers. Use TLS, restrict network access as supported by the hosting plan, and use a supported app/database region pair. Reuse a connection promise per runtime instance, and configure pool sizes and timeouts based on observed load.

### 12.2 Index and migration workflow

- Version-control migrations with explicit IDs and append each entry to the ordered registry in `src/server/database/migrations/`.
- Create collections/indexes before enabling features that depend on unique constraints.
- Use additive changes first: optional field, backfill, verify, then tighten validation.
- Backfill in bounded cursor-based batches, checkpoint progress and make migrations idempotent.
- Inspect duplicate records before unique index creation; never silently merge accounts or guest groups.
- Disable automatic index creation in production; explicitly apply reviewed indexes. Mongoose documentation recommends controlling production index creation [4].
- Record migration completion in a small migration ledger or deployment metadata; if a database collection is used, it is infrastructure metadata beyond the 23 domain/operational collections above.
- Assess recovery and rollback before approving any destructive change. Document any irreversible effects.
- Require explicit approval and target verification before shared migrations or destructive operations. Rehearse on the existing isolated fixtures. The CLI requires the explicitly supplied migration URI, exact database name and `--shared` for the shared target.

`npm run db:migrate` processes the explicit migration registry in order. It skips ledger entries, applies each pending migration, and records completion only after all its operations succeed. Migration `001` remains immutable. Migration `002` adds the wedding and membership indexes, including the partial unique index for active memberships. Separate index, seed, and verification commands can be added as those workflows are implemented. Production seeds must never insert sample users, known passwords or fictional wedding data. Seed only code-level defaults where necessary; fixtures belong in test environments.

### 12.3 Backup and recovery

Database and R2 data have separate recovery needs. Production recovery capabilities, recovery time and possible data loss remain unverified. Dedicated backup setup and recovery drills are outside project completion scope. If a restore is approved later, isolate it, disable sending and workers, reconcile media references and jobs, and verify deletion and credential revocation before exposing restored data.

## 13. Database testing and acceptance criteria

| Test | Expected result |
|---|---|
| Two users register same normalized email | Exactly one succeeds |
| One user creates/joins two weddings concurrently | Only one active membership |
| Two Admins simultaneously demote/leave | At least one active Admin remains |
| Removed manager uses existing JWT | New wedding operation denied |
| Account reset races with refresh | Old authVersion cannot obtain usable new session |
| Invitation intended for pre-registered unverified account | Secure mailbox claim required; previous sessions revoked |
| Organizer guesses foreign task/vendor/expense ID | Denied, no data exposure |
| Cross-tenant reference assigned | Validation rejects link |
| Invitation revoked while guest submits RSVP | Stale generation cannot commit after revocation |
| Repeated accepted RSVP with +3 | Four attendees, not cumulative increments |
| Accepted response changes to declined | Zero attendees from group |
| Two photo uploads compete for final quota | Only permitted reservation succeeds |
| Upload file differs from declared type/size | Rejected or safely revalidated, never unsafe publication |
| R2 succeeds, DB commit fails | Retry or cleanup; no publicly visible orphan |
| Same job claimed by two processors | One winning lease, fenced state updates |
| Email accepted but response lost | Idempotent replay/reconciliation; no blind retry outside provider window |
| Duplicate/out-of-order webhook | No duplicate outcome or status regression |
| Delete vendor with paid expenses | Expense totals unchanged, historical labels preserved |
| Wedding deletion interrupted | Resume from checkpoint; no new guest access |
| Expired token still physically present | Access denied regardless of TTL delay |
| Restore backup containing old email jobs | Jobs paused and reconciled before resume |

Use integration tests against a real isolated MongoDB replica set, not solely mocked model calls. Seed workloads representative of 1,000 guest groups, 5,000 photo metadata records and multiple weddings. Run explain plans for key lists, aggregates and job claims. Measure database/index storage and connection behavior under concurrent Vercel invocations. Unit-test date parsing, money arithmetic, enum transitions and validation; use Playwright for end-to-end flows. Schema definitions and indexes in this document have not been executed against a live database and must be validated during implementation.

## 14. Implementation sequence

| Milestone | Collections / deliverables |
|---|---|
| 1 — Identity and tenant foundation | users, sessions, password_reset_tokens, weddings, wedding_memberships, organizer_invitations, rate_limits; auth and isolation tests |
| 2 — Wedding planning | events, tasks, expenses, vendors; category constants, dashboard aggregation and calendar |
| 3 — Invitations and email | guests, guest_invitations, email_campaigns, email_deliveries, jobs, provider_webhook_events; grouped RSVP, batch and webhook tests |
| 4 — Wedding website | wedding_websites, livestreams; slug and visibility constraints |
| 5 — Media | albums, media_assets, gallery_access_links; quota, upload processing, private access and deletion |
| 6 — Settings, reports and operations | abuse_reports, operational administration, retention, recovery, index review and load tests |

Dependencies may move forward where necessary: basic auth and organizer emails require the email delivery/job subset during milestone 1; profile and cover uploads require a small media subset before gallery completion. Introduce collections only when used. Prioritize data integrity and tenant isolation from the first migration.

## 15. Decisions to verify before project completion

| Item | Status / required verification |
|---|---|
| 23 collection boundaries | Proposed physical design; confirm during implementation review |
| Account claim support path | Required security safeguard for no-verification signup; define precise flow in LLD |
| High-volume email enablement | Proposed controlled operator flag and strict quotas; confirm before project completion |
| Exact Mongoose/MongoDB versions | Select and test during project setup |
| Field lengths, initial quotas, session durations | Proposed configurable defaults |
| Published website update semantics | Explicit saved/published configuration, no version history; confirm API/UI behavior |
| Receipt formats | Image-only initially proposed; PDF support is not assumed |
| Media processing concurrency and native modules | Test Sharp on Vercel runtime |
| Index selectivity and costs | Validate with representative query plans and load |
| Deletion and completed-wedding retention | Verify against the approved policy before project completion |
| Provider storage and email retry constraints | Verify current policies and SDK behavior before release |

The physical model deliberately avoids budgets, payment schedules, accommodation, individual family-member attendance, guest accounts, AI, manual photo approval, compulsory signup email verification, activity feeds and analytics. No Redis or other database infrastructure is introduced. Session-based authentication retains JWTs as agreed in the SDAD. The document is a proposed design baseline, not evidence of an implemented or load-tested system.

## 16. Technical references

- [1] MongoDB — Partial indexes: https://www.mongodb.com/docs/manual/core/index-partial/ ; unique indexes: https://www.mongodb.com/docs/manual/core/index-unique/
- [2] MongoDB — TTL indexes: https://www.mongodb.com/docs/manual/core/index-ttl/
- [3] MongoDB — Atomicity and transactions: https://www.mongodb.com/docs/manual/core/write-operations-atomicity/ ; production considerations: https://www.mongodb.com/docs/manual/core/transactions-production-consideration/
- [4] Mongoose — Production indexes: https://mongoosejs.com/docs/production/indexes.html ; schemas: https://mongoosejs.com/docs/guide.html ; connections: https://mongoosejs.com/docs/connections.html
- [5] Mongoose — Transactions: https://mongoosejs.com/docs/transactions.html ; validation: https://mongoosejs.com/docs/validation.html
- [6] Resend — Batch idempotency keys: https://resend.com/changelog/batch-idempotency-keys/
- [7] Cloudflare R2 — Presigned URLs: https://developers.cloudflare.com/r2/api/s3/presigned-urls/
- [8] Google Places — Policies and attribution: https://developers.google.com/maps/documentation/places/web-service/policies
- [9] OWASP — Password storage: https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html
- [10] Project baseline — Make_My_Marriage_SDAD_v1.0.md, especially sections 2, 5, 6, 8–10, 14–17.

**End of Database Design & Schema Document — v1.0**
