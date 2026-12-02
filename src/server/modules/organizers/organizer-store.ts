import "server-only";
import type { Connection, Types } from "mongoose";
import { authUnavailable } from "@/server/auth/auth-errors";
import {
  usesFixtureIndexes,
  mongoConnection,
} from "@/server/database/connection";
import { organizerCollaborationMigration } from "@/server/database/migrations/003-organizer-collaboration.mjs";
import type {
  InvitationStatus,
  OrganizerEmailStatus,
  OrganizerRole,
} from "@/shared/contracts/organizers";

export type Invitation = {
  _id: Types.ObjectId;
  weddingId: Types.ObjectId;
  recipientEmail: string;
  normalizedRecipientEmail: string;
  invitedByUserId: Types.ObjectId;
  role: OrganizerRole;
  status: InvitationStatus;
  tokenDigest: string;
  credentialVersion: number;
  generation: number;
  deliveryId: Types.ObjectId;
  expiresAt: Date;
  createdAt: Date;
  updatedAt: Date;
  acceptedAt?: Date;
  acceptedByUserId?: Types.ObjectId;
  cancelledAt?: Date;
  lastDispatchAt?: Date;
  purgeAt?: Date;
};

export type OrganizerDelivery = {
  _id: Types.ObjectId;
  scope: "WEDDING";
  purpose: "ORGANIZER_INVITATION";
  weddingId: Types.ObjectId;
  organizerInvitationId: Types.ObjectId;
  batchJobId: Types.ObjectId;
  recipientEmail: string;
  dedupeKey: string;
  credentialGeneration: number;
  encryptedPayload?: string;
  payloadKeyVersion: "1";
  status: OrganizerEmailStatus;
  failureCode?: string;
  providerEmailId?: string;
  acceptedAt?: Date;
  deliveredAt?: Date;
  bouncedAt?: Date;
  lastProviderEventAt?: Date;
  createdAt: Date;
  purgeAt?: Date;
};

export type OrganizerEmailPayload = {
  from: string;
  subject: string;
  html: string;
  text: string;
};

export type OrganizerJob = {
  _id: Types.ObjectId;
  scope: "WEDDING";
  type: "EMAIL_BATCH";
  purpose: "ORGANIZER_INVITATION";
  weddingId: Types.ObjectId;
  dedupeKey: string;
  payload: { deliveryIds: [Types.ObjectId] };
  status:
    | "PENDING"
    | "PROCESSING"
    | "COMPLETED"
    | "FAILED"
    | "CANCELLED"
    | "NEEDS_REVIEW";
  attemptCount: number;
  maxAttempts: number;
  nextAttemptAt: Date;
  leaseOwner?: string;
  leaseUntil?: Date;
  leaseGeneration: number;
  firstDispatchAt?: Date;
  providerIdempotencyKey: string;
  dispatchState: "NOT_STARTED" | "ATTEMPTED" | "CONFIRMED" | "UNKNOWN";
  quotaReservedAt?: Date;
  finishedAt?: Date;
  purgeAt?: Date;
  createdAt: Date;
};

async function initialize(connection: Connection) {
  const db = connection.db;
  if (!db) throw authUnavailable();
  const { id, collections } = organizerCollaborationMigration;
  if (!usesFixtureIndexes(connection)) {
    if (
      !(await db
        .collection<{ _id: string }>("schema_migrations")
        .findOne({ _id: id }))
    )
      throw authUnavailable();
  } else {
    for (const [name, indexes] of Object.entries(collections)) {
      await db.collection(name).createIndexes(indexes);
    }
  }
  return {
    connection,
    invitations: db.collection<Invitation>("organizer_invitations"),
    deliveries: db.collection<OrganizerDelivery>("email_deliveries"),
    jobs: db.collection<OrganizerJob>("jobs"),
  };
}

const stores = new WeakMap<Connection, ReturnType<typeof initialize>>();

export async function organizerStore() {
  const connection = await mongoConnection();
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
