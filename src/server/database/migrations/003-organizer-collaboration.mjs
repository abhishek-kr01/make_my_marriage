/** @type {{id: string, collections: Record<string, import("mongoose").mongo.IndexDescription[]>}} */
export const organizerCollaborationMigration = {
  id: "003-organizer-collaboration",
  collections: {
    organizer_invitations: [
      { name: "tokenDigest_1", key: { tokenDigest: 1 }, unique: true },
      {
        name: "pending_wedding_recipient",
        key: { weddingId: 1, normalizedRecipientEmail: 1 },
        unique: true,
        partialFilterExpression: { status: "PENDING" },
      },
      {
        name: "weddingId_1_status_1_createdAt_-1",
        key: { weddingId: 1, status: 1, createdAt: -1 },
      },
      { name: "status_1_expiresAt_1", key: { status: 1, expiresAt: 1 } },
      { name: "purgeAt_1", key: { purgeAt: 1 }, expireAfterSeconds: 0 },
    ],
    email_deliveries: [
      { name: "dedupeKey_1", key: { dedupeKey: 1 }, unique: true },
      {
        name: "providerEmailId_1",
        key: { providerEmailId: 1 },
        unique: true,
        partialFilterExpression: { providerEmailId: { $type: "string" } },
      },
      {
        name: "weddingId_1_organizerInvitationId_1_createdAt_-1",
        key: { weddingId: 1, organizerInvitationId: 1, createdAt: -1 },
      },
      { name: "purgeAt_1", key: { purgeAt: 1 }, expireAfterSeconds: 0 },
    ],
    jobs: [
      { name: "dedupeKey_1", key: { dedupeKey: 1 }, unique: true },
      {
        name: "status_1_nextAttemptAt_1__id_1",
        key: { status: 1, nextAttemptAt: 1, _id: 1 },
      },
      { name: "status_1_leaseUntil_1", key: { status: 1, leaseUntil: 1 } },
      {
        name: "weddingId_1_type_1_createdAt_-1",
        key: { weddingId: 1, type: 1, createdAt: -1 },
      },
      { name: "purgeAt_1", key: { purgeAt: 1 }, expireAfterSeconds: 0 },
    ],
  },
};
