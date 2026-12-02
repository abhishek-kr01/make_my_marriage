import { usesFixtureIndexes } from "@/server/database/connection";
import "server-only";
import {
  Types,
  type Connection,
  type ClientSession,
  type mongo,
} from "mongoose";
import { authUnavailable, AuthError } from "@/server/auth/auth-errors";
import { weddingPlanningMigration } from "@/server/database/migrations/004-wedding-planning.mjs";
import { weddingStore } from "@/server/modules/weddings/wedding-store";
import type { PlanningKind } from "@/shared/contracts/planning";

export type PlanningRow = {
  _id: Types.ObjectId;
  weddingId: Types.ObjectId;
  createdByUserId: Types.ObjectId;
  revision: number;
  createdAt: Date;
  updatedAt: Date;
  name?: string;
  title?: string;
  businessName?: string;
  status?: string;
  visibility?: string;
  localStartDate?: string;
  localEndDate?: string;
  startsAt?: Date;
  endsAt?: Date;
  dueDate?: string;
  completedAt?: Date;
  expenseDate?: string;
  amountInPaise?: number;
  category?: string;
  eventId?: Types.ObjectId;
  vendorId?: Types.ObjectId;
  assignedMembershipId?: Types.ObjectId;
  eventIds?: Types.ObjectId[];
  eventLabelSnapshot?: string;
  vendorLabelSnapshot?: string;
  receiptAssetId?: Types.ObjectId;
  checklistDedupKey?: string;
};

async function initialize(connection: Connection) {
  const db = connection.db;
  if (!db) throw authUnavailable();
  const { id, collections } = weddingPlanningMigration;
  if (!usesFixtureIndexes(connection)) {
    if (
      !(await db
        .collection<{ _id: string }>("schema_migrations")
        .findOne({ _id: id }))
    )
      throw authUnavailable();
  } else {
    for (const [name, indexes] of Object.entries(collections))
      await db.collection(name).createIndexes(indexes);
  }
  return db;
}
const stores = new WeakMap<Connection, ReturnType<typeof initialize>>();

export async function planningStore() {
  const { connection } = await weddingStore();
  let initialized = stores.get(connection);
  if (!initialized) {
    initialized = initialize(connection).catch((error: unknown) => {
      stores.delete(connection);
      throw error;
    });
    stores.set(connection, initialized);
  }
  return initialized;
}

export function planningId(value: string) {
  if (!/^[a-f\d]{24}$/i.test(value)) throw missingPlanning();
  return new Types.ObjectId(value);
}

export function missingPlanning() {
  return new AuthError(
    404,
    "NOT_FOUND",
    "This planning record is unavailable.",
  );
}

export async function planningRow(
  db: mongo.Db,
  kind: PlanningKind,
  weddingId: Types.ObjectId,
  id: string,
  session?: ClientSession,
) {
  const row = await db
    .collection<PlanningRow>(kind)
    .findOne({ _id: planningId(id), weddingId }, { session });
  if (!row) throw missingPlanning();
  return row;
}
