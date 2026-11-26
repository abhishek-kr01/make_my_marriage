export const organizerAccountsMigration = {
  id: "001-organizer-accounts",
  collections: {
    users: [
      { name: "normalizedEmail_1", key: { normalizedEmail: 1 }, unique: true },
    ],
    sessions: [
      { name: "expiresAt_1", key: { expiresAt: 1 }, expireAfterSeconds: 0 },
      { name: "userId_1_revokedAt_1", key: { userId: 1, revokedAt: 1 } },
    ],
    rate_limits: [
      { name: "expiresAt_1", key: { expiresAt: 1 }, expireAfterSeconds: 0 },
    ],
    password_reset_tokens: [
      { name: "tokenDigest_1", key: { tokenDigest: 1 }, unique: true },
      { name: "expiresAt_1", key: { expiresAt: 1 }, expireAfterSeconds: 0 },
      { name: "userId_1_createdAt_-1", key: { userId: 1, createdAt: -1 } },
    ],
    password_reset_deliveries: [
      { name: "purgeAt_1", key: { purgeAt: 1 }, expireAfterSeconds: 0 },
      { name: "state_1_nextAttemptAt_1", key: { state: 1, nextAttemptAt: 1 } },
      {
        name: "providerEmailId_1",
        key: { providerEmailId: 1 },
        unique: true,
        sparse: true,
      },
    ],
    provider_webhook_events: [
      { name: "purgeAt_1", key: { purgeAt: 1 }, expireAfterSeconds: 0 },
      {
        name: "applied_1_providerEmailId_1",
        key: { applied: 1, providerEmailId: 1 },
      },
    ],
  },
};
