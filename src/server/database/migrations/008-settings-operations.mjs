/** @type {{id: string, collections: Record<string, import("mongoose").mongo.IndexDescription[]>}} */
export const settingsOperationsMigration = {
  id: "008-settings-operations",
  collections: {
    lifecycle_jobs: [
      { name: "deletion_due", key: { nextAt: 1, leaseUntil: 1 } },
    ],
    users: [{ name: "operator_status", key: { platformRole: 1, status: 1 } }],
  },
};
