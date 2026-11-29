import { organizerAccountsMigration } from "./001-organizer-accounts.mjs";
import { weddingWorkspacesMigration } from "./002-wedding-workspaces.mjs";
import { organizerCollaborationMigration } from "./003-organizer-collaboration.mjs";
import { weddingPlanningMigration } from "./004-wedding-planning.mjs";
import { guestInvitationMigration } from "./005-guest-invitations.mjs";
import { weddingWebsiteMigration } from "./006-wedding-website.mjs";
import { privateMediaMigration } from "./007-private-media.mjs";
import { settingsOperationsMigration } from "./008-settings-operations.mjs";

// Append migrations in ascending order. Keep applied definitions immutable.
export const migrations = [
  organizerAccountsMigration,
  weddingWorkspacesMigration,
  organizerCollaborationMigration,
  weddingPlanningMigration,
  guestInvitationMigration,
  weddingWebsiteMigration,
  privateMediaMigration,
  settingsOperationsMigration,
];
