import { usesFixtureIndexes } from "@/server/database/connection";
import "server-only";
import { type Connection, type ClientSession, type Types } from "mongoose";
import { AuthError, authUnavailable } from "@/server/auth/auth-errors";
import { weddingStore } from "@/server/modules/weddings/wedding-store";
import { guestInvitationMigration } from "@/server/database/migrations/005-guest-invitations.mjs";
import type {
  GuestInput,
  InvitationState,
  RSVPStatus,
} from "@/shared/contracts/guests";
import {
  planningId,
  type PlanningRow,
} from "@/server/modules/planning/planning-store";

export type GuestRow = Omit<
  GuestInput,
  "invitedEventIds" | "familySide" | "maxAdditionalGuests"
> & {
  _id: Types.ObjectId;
  weddingId: Types.ObjectId;
  createdByUserId: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
  revision: number;
  invitedEventIds: Types.ObjectId[];
  familySide: NonNullable<GuestInput["familySide"]>;
  maxAdditionalGuests: number;
  normalizedEmail?: string;
  invitationState: InvitationState;
  invitationGeneration: number;
  remindersOptedOutAt?: Date;
  rsvp: {
    status: RSVPStatus;
    additionalGuests: number;
    message?: string;
    respondedAt?: Date;
    source?: "GUEST" | "ORGANIZER";
    updatedByUserId?: Types.ObjectId;
  };
};
export type GuestCredential = {
  _id: Types.ObjectId;
  weddingId: Types.ObjectId;
  guestId: Types.ObjectId;
  credentialVersion: number;
  tokenDigest: string;
  encryptedToken?: string;
  keyVersion: "1";
  generation: number;
  status: "ISSUED" | "REVOKED";
  issuedAt: Date;
  expiresAt?: Date;
  revokedAt?: Date;
};

async function initialize(connection: Connection) {
  const db = connection.db;
  if (!db) throw authUnavailable();
  const { id, collections } = guestInvitationMigration;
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
  return {
    db,
    connection,
    guests: db.collection<GuestRow>("guests"),
    credentials: db.collection<GuestCredential>("guest_invitations"),
    events: db.collection<PlanningRow>("events"),
  };
}
const stores = new WeakMap<Connection, ReturnType<typeof initialize>>();
export async function guestStore() {
  const { connection } = await weddingStore();
  let store = stores.get(connection);
  if (!store) {
    store = initialize(connection).catch((error: unknown) => {
      stores.delete(connection);
      throw error;
    });
    stores.set(connection, store);
  }
  return store;
}
export function guestMissing() {
  return new AuthError(
    404,
    "NOT_FOUND",
    "This guest group or invitation is unavailable.",
  );
}
export async function findGuest(
  weddingId: Types.ObjectId,
  id: string,
  session?: ClientSession,
) {
  if (!/^[a-f\d]{24}$/i.test(id)) throw guestMissing();
  const row = await (
    await guestStore()
  ).guests.findOne({ weddingId, _id: planningId(id) }, { session });
  if (!row) throw guestMissing();
  return row;
}

export async function eligibleGuestEvents(
  weddingId: Types.ObjectId,
  ids: Types.ObjectId[],
  session?: ClientSession,
) {
  return (await guestStore()).events
    .find(
      {
        weddingId,
        _id: { $in: ids },
        status: { $in: ["SCHEDULED", "COMPLETED"] },
        visibility: { $in: ["INVITED_GUESTS", "PUBLISHED_WEBSITE"] },
        localStartDate: { $type: "string" },
      },
      { session },
    )
    .sort({ localStartDate: 1, startsAt: 1, _id: 1 })
    .toArray();
}
export const activeExpiry = (now: Date) => ({
  $or: [{ expiresAt: { $exists: false } }, { expiresAt: { $gt: now } }],
});
