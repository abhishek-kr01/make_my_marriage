import { organizerAccountsMigration } from "./001-organizer-accounts.mjs";
import { weddingWorkspacesMigration } from "./002-wedding-workspaces.mjs";

// Append migrations in ascending order. Keep applied definitions immutable.
export const migrations = [
  organizerAccountsMigration,
  weddingWorkspacesMigration,
];
