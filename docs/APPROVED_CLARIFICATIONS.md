# Approved product and database clarifications

Approved on 26 November 2026 during the Phase 0 review. These decisions supplement the existing design documents.

## Invitation event eligibility

An event with `INVITED_GUESTS` visibility can appear in a personalized invitation even when the wedding website has never been published. Evaluate the event's status and visibility within the wedding and the guest's invited event IDs. Scheduled or completed events are eligible when guest-visible and within the invitation scope. Draft and cancelled events are ineligible for new invitations. Apply the existing credential and lifecycle checks alongside these rules.

See [database design §6.7](DATABASE_DESIGN.md#67-events--ceremonies) and [API specification §6.10](API_SPECIFICATION.md#610-digital-invitations-and-guest-rsvp-m13-m14).

## Checklist deduplication

Add optional `tasks.checklistItemKey` and `tasks.checklistDedupKey` fields for tasks created from templates. Derive the deduplication key deterministically from the template item identity (including its template) and the event identity, using a consistent no-event value for unlinked tasks. Add a partial unique index on `{ weddingId: 1, checklistDedupKey: 1 }` that covers documents with a string deduplication key. Reapplying a template returns the existing task for the same wedding, template item, and event.

See [database design §6.8](DATABASE_DESIGN.md#68-tasks--wedding-tasks) and [API specification §6.6](API_SPECIFICATION.md#66-tasks-and-checklist-templates-m07).

## Invitation message

Add an optional plain-text `guests.invitationMessage` field, capped at 2,000 characters per the API specification. It belongs to the guest record and may be used for that group's invitations.

See [database design §6.11](DATABASE_DESIGN.md#611-guests--invitation-groups-and-embedded-rsvp) and [API specification §6.10](API_SPECIFICATION.md#610-digital-invitations-and-guest-rsvp-m13-m14).

## Phase 0 decisions approved on 28 November 2026

- Wedding completion is Admin-only and retains workspace access according to the retention policy.
- Expense summaries apply all expense list filters, excluding pagination and sorting. Receipt uploads initially accept validated JPEG, PNG and WebP images.
- An ownership recovery or secure claim that conflicts with an existing wedding membership restricts access to that workspace until securely resolved. Keep the active membership slot, revoke prior sessions during the security transition, avoid automatic transfer, and keep private wedding information out of the conflict response. Confirm the support resolution procedure before enabling the affected membership flow.
- The workspace-unavailable screen directs the signed-in user to the support form. It does not expose the prior wedding or transfer the held membership.
- Wedding suspension revokes outstanding organizer invitations, guest invitation credentials, and the shared gallery credential. Restoration preserves revocation. A permitted organizer must explicitly reissue or rotate the relevant credential.
- Per-device session management and a single aggregate wedding-data archive are outside V1. Individual approved reports and exports remain in scope.
- Signup and password reset use an 8–128 character password policy and allow spaces. Signup has no mandatory mailbox verification step. Sensitive joining and recovery flows use mailbox proof where required.

## Milestone 8 scope confirmed on 2 December 2026

- Local development and the deployed application retain the existing MongoDB Atlas database, credentials and connection configuration. Use existing isolated automated fixtures for write and destructive tests. Keep migration, tenant and credential safeguards.
- Preserve the existing Vercel configuration. Dedicated backup infrastructure, backup configuration and recovery drills are outside project completion scope. Document production recovery limitations.
- Milestone 8 covers functional completeness, security, reliability, error handling, performance, accessibility, responsive design, code quality, documentation and final deployed verification. Milestone 7 stays open until hosted automatic lifecycle cleanup passes. Google Places and RSVP confirmation emails remain deferred.

## Milestone 8 retention and support decisions on 3 December 2026

- Keep completed wedding records and media until an authorized deletion. An access expiry restricts access and does not queue deletion. Authorized deletion uses the existing lifecycle cleanup procedure.
- The owner is the responsible support operator. Keep ownership-conflict access holds and the one-active-membership rule in force. Rehearse the existing procedure with synthetic accounts before handling a live conflict.
- Retain existing MongoDB credentials, Vercel configuration and infrastructure. The owner approved the final public policy wording, support procedure and project completion with the documented verification limitations accepted as unverified.
