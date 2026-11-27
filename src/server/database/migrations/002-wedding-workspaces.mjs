export const weddingWorkspacesMigration = {
  id: "002-wedding-workspaces",
  collections: {
    weddings: [
      {
        name: "lifecycle_1_createdAt_-1",
        key: { lifecycle: 1, createdAt: -1 },
      },
      {
        name: "status_1_retentionUntil_1",
        key: { status: 1, retentionUntil: 1 },
      },
    ],
    wedding_memberships: [
      {
        name: "userId_1",
        key: { userId: 1 },
        unique: true,
        partialFilterExpression: { status: "ACTIVE" },
      },
      {
        name: "weddingId_1_status_1_role_1",
        key: { weddingId: 1, status: 1, role: 1 },
      },
      {
        name: "weddingId_1_userId_1_createdAt_-1",
        key: { weddingId: 1, userId: 1, createdAt: -1 },
      },
    ],
  },
};
