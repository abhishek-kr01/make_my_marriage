import { organizerAccountsMigration } from "./001-organizer-accounts.mjs";

// Append migrations in ascending order. Keep applied definitions immutable.
export const migrations = [organizerAccountsMigration];
