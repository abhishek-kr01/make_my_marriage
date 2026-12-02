import "server-only";
import {
  Schema,
  type Connection,
  type InferSchemaType,
  type Types,
} from "mongoose";
import { authUnavailable } from "@/server/auth/auth-errors";
import {
  usesFixtureIndexes,
  discardMongoConnection,
  mongoConnection,
} from "@/server/database/connection";
import { organizerAccountsMigration } from "@/server/database/migrations/001-organizer-accounts.mjs";

const userSchema = new Schema(
  {
    name: { type: String, required: true },
    email: { type: String, required: true },
    normalizedEmail: { type: String, required: true, unique: true },
    passwordHash: { type: String, required: true, select: false },
    status: {
      type: String,
      enum: ["ACTIVE", "SUSPENDED", "DELETING"],
      default: "ACTIVE",
      required: true,
    },
    platformRole: {
      type: String,
      enum: ["NONE", "OPERATOR"],
      default: "NONE",
      required: true,
    },
    authVersion: { type: Number, default: 0, required: true },
    lastLoginAt: Date,
    passwordResetRequestedAt: Date,
    passwordChangedAt: Date,
    emailOwnershipProvenAt: Date,
    profileAssetId: Schema.Types.ObjectId,
  },
  { collection: "users", timestamps: true },
);

const sessionSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, required: true },
    refreshDigest: { type: String, required: true },
    generation: { type: Number, required: true },
    authVersion: { type: Number, required: true },
    expiresAt: { type: Date, required: true, expires: 0 },
    lastUsedAt: { type: Date, required: true },
    revokedAt: Date,
    revokeReason: String,
  },
  { collection: "sessions" },
);
sessionSchema.index({ userId: 1, revokedAt: 1 });

const resetTokenSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, required: true },
    authVersion: { type: Number, required: true },
    tokenDigest: { type: String, required: true, unique: true },
    expiresAt: { type: Date, required: true, expires: 0 },
    consumedAt: Date,
    revokedAt: Date,
  },
  { collection: "password_reset_tokens", timestamps: true },
);
resetTokenSchema.index({ userId: 1, createdAt: -1 });

const resetDeliverySchema = new Schema(
  {
    _id: { type: Schema.Types.ObjectId, required: true },
    recipient: { type: String, required: true },
    sender: { type: String, required: true },
    origin: { type: String, required: true },
    encryptedToken: String,
    state: {
      type: String,
      enum: [
        "PENDING",
        "PROCESSING",
        "ACCEPTED",
        "FAILED",
        "SKIPPED",
        "NEEDS_REVIEW",
      ],
      required: true,
    },
    attempts: { type: Number, required: true },
    expiresAt: { type: Date, required: true },
    purgeAt: { type: Date, required: true, expires: 0 },
    nextAttemptAt: { type: Date, required: true },
    leaseUntil: Date,
    leaseId: String,
    quotaWindowStart: Date,
    providerEmailId: String,
    failureCode: String,
    deliveryStatus: String,
    deliveryEventAt: Date,
  },
  { collection: "password_reset_deliveries" },
);
resetDeliverySchema.index({ state: 1, nextAttemptAt: 1 });
resetDeliverySchema.index(
  { providerEmailId: 1 },
  { unique: true, sparse: true },
);

const emailEventSchema = new Schema(
  {
    _id: { type: String, required: true },
    providerEmailId: { type: String, required: true },
    status: { type: String, required: true },
    eventAt: { type: Date, required: true },
    purgeAt: { type: Date, required: true, expires: 0 },
    applied: { type: Boolean, default: false, required: true },
  },
  { collection: "provider_webhook_events" },
);
emailEventSchema.index({ applied: 1, providerEmailId: 1 });

const rateLimitSchema = new Schema(
  {
    _id: { type: String, required: true },
    count: { type: Number, required: true },
    expiresAt: { type: Date, required: true, expires: 0 },
  },
  { collection: "rate_limits" },
);

type User = InferSchemaType<typeof userSchema>;
type Session = InferSchemaType<typeof sessionSchema>;
type RateLimit = InferSchemaType<typeof rateLimitSchema>;
type ResetToken = InferSchemaType<typeof resetTokenSchema>;
type ResetDelivery = InferSchemaType<typeof resetDeliverySchema>;
type EmailEvent = InferSchemaType<typeof emailEventSchema>;
export type AuthUser = User & { _id: Types.ObjectId };

const database = globalThis as typeof globalThis & {
  mongoAuthStores?: WeakMap<Connection, ReturnType<typeof initialize>>;
};
const stores = (database.mongoAuthStores ??= new WeakMap());

async function initialize(connection: Connection) {
  if (!usesFixtureIndexes(connection)) {
    const migration = await connection.db
      ?.collection<{ _id: string }>("schema_migrations")
      .findOne({ _id: organizerAccountsMigration.id });
    if (!migration)
      throw new Error("Organizer account indexes have not been migrated");
  }
  const users = connection.model<User>("User", userSchema);
  const sessions = connection.model<Session>("Session", sessionSchema);
  const rateLimits = connection.model<RateLimit>("RateLimit", rateLimitSchema);
  const resetTokens = connection.model<ResetToken>(
    "PasswordResetToken",
    resetTokenSchema,
  );
  const resetDeliveries = connection.model<ResetDelivery>(
    "PasswordResetDelivery",
    resetDeliverySchema,
  );
  const emailEvents = connection.model<EmailEvent>(
    "ProviderWebhookEvent",
    emailEventSchema,
  );
  if (usesFixtureIndexes(connection)) {
    try {
      await Promise.all(
        [
          users,
          sessions,
          rateLimits,
          resetTokens,
          resetDeliveries,
          emailEvents,
        ].map((model) => model.init()),
      );
    } catch (error) {
      await discardMongoConnection(connection).catch(() => {});
      throw error;
    }
  }
  return {
    connection,
    users,
    sessions,
    rateLimits,
    resetTokens,
    resetDeliveries,
    emailEvents,
  };
}

export async function authStore() {
  try {
    const connection = await mongoConnection();
    let store = stores.get(connection);
    if (!store) {
      store = initialize(connection).catch((error) => {
        stores.delete(connection);
        throw error;
      });
      stores.set(connection, store);
    }
    return await store;
  } catch (error) {
    console.error("Account database initialization failed", {
      error: error instanceof Error ? error.name : "UnknownError",
    });
    throw authUnavailable();
  }
}
