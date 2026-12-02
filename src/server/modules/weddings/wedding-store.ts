import "server-only";
import {
  Schema,
  type Connection,
  type InferSchemaType,
  type Model,
  type Types,
} from "mongoose";
import { authUnavailable } from "@/server/auth/auth-errors";
import {
  usesFixtureIndexes,
  mongoConnection,
} from "@/server/database/connection";
import { weddingWorkspacesMigration } from "@/server/database/migrations/002-wedding-workspaces.mjs";

const objectId = Schema.Types.ObjectId;
const locationSchema = new Schema(
  {
    venueName: String,
    addressLine1: String,
    addressLine2: String,
    locality: String,
    city: String,
    district: String,
    state: String,
    postalCode: String,
    countryCode: { type: String, required: true },
    latitude: Number,
    longitude: Number,
    googlePlaceId: String,
    mapsUrl: String,
  },
  { _id: false },
);

const weddingSchema = new Schema(
  {
    title: { type: String, required: true },
    couple: {
      partnerOneName: { type: String, required: true },
      partnerTwoName: { type: String, required: true },
    },
    weddingDate: String,
    timezone: { type: String, required: true },
    location: locationSchema,
    tradition: String,
    description: String,
    estimatedGuestCount: Number,
    coverAssetId: objectId,
    coupleAssetId: objectId,
    createdByUserId: { type: objectId, required: true },
    status: {
      type: String,
      enum: ["PLANNING", "COMPLETED"],
      default: "PLANNING",
      required: true,
    },
    lifecycle: {
      type: String,
      enum: ["ACTIVE", "SUSPENDED", "DELETING"],
      default: "ACTIVE",
      required: true,
    },
    completedAt: Date,
    retentionUntil: Date,
    membershipVersion: { type: Number, default: 1, required: true },
    accessVersion: { type: Number, default: 0, required: true },
    credentialVersion: { type: Number, default: 0, required: true },
    settings: {
      currency: { type: String, enum: ["INR"], default: "INR", required: true },
      rsvpDeadlineAt: Date,
      defaultAdditionalGuests: { type: Number, default: 5, required: true },
      customExpenseCategories: [String],
      customVendorCategories: [String],
      customGuestCategories: [String],
      galleryEnabled: { type: Boolean, default: false, required: true },
      guestUploadsEnabled: { type: Boolean, default: false, required: true },
      bulkEmailEnabled: { type: Boolean, default: false, required: true },
    },
    limits: {
      maxOrganizers: { type: Number, default: 10 },
      maxEvents: { type: Number, default: 30 },
      maxTasks: { type: Number, default: 500 },
      maxExpenses: { type: Number, default: 1000 },
      maxVendors: { type: Number, default: 100 },
      maxGuests: { type: Number, default: 500 },
      maxAlbums: { type: Number, default: 30 },
      maxPhotos: { type: Number, default: 5000 },
      storageBytes: { type: Number, default: 2_000_000_000 },
      dailyWeddingEmails: { type: Number, default: 500 },
      dailyVendorSearches: { type: Number, default: 30 },
    },
    usage: {
      reservedMediaBytes: { type: Number, default: 0 },
      storedMediaBytes: { type: Number, default: 0 },
      reservedPhotoCount: { type: Number, default: 0 },
      storedPhotoCount: { type: Number, default: 0 },
    },
  },
  { collection: "weddings", timestamps: true },
);

const membershipSchema = new Schema(
  {
    weddingId: { type: objectId, required: true },
    userId: { type: objectId, required: true },
    role: { type: String, enum: ["ADMIN", "MANAGER"], required: true },
    relationshipLabel: String,
    status: {
      type: String,
      enum: ["ACTIVE", "REMOVED", "LEFT"],
      required: true,
    },
    invitedByUserId: objectId,
    accessHeldAt: Date,
    joinedAt: { type: Date, required: true },
    endedAt: Date,
    endedByUserId: objectId,
  },
  { collection: "wedding_memberships", timestamps: true },
);

weddingSchema.index({ lifecycle: 1, createdAt: -1 });
weddingSchema.index({ status: 1, retentionUntil: 1 });
membershipSchema.index(
  { userId: 1 },
  { unique: true, partialFilterExpression: { status: "ACTIVE" } },
);
membershipSchema.index({ weddingId: 1, status: 1, role: 1 });
membershipSchema.index({ weddingId: 1, userId: 1, createdAt: -1 });

type Wedding = InferSchemaType<typeof weddingSchema>;
type Membership = InferSchemaType<typeof membershipSchema>;
export type WeddingRecord = Wedding & { _id: Types.ObjectId };
export function withinWeddingRetention(
  wedding: Pick<WeddingRecord, "retentionUntil">,
) {
  return (
    !wedding.retentionUntil || wedding.retentionUntil.getTime() > Date.now()
  );
}

const stores = new WeakMap<Connection, ReturnType<typeof initialize>>();

async function initialize(connection: Connection) {
  if (!usesFixtureIndexes(connection)) {
    const applied = await connection.db
      ?.collection<{ _id: string }>("schema_migrations")
      .findOne({
        _id: weddingWorkspacesMigration.id,
      });
    if (!applied) throw authUnavailable();
  }
  const weddings =
    (connection.models.Wedding as Model<Wedding> | undefined) ??
    connection.model<Wedding>("Wedding", weddingSchema);
  const memberships =
    (connection.models.WeddingMembership as Model<Membership> | undefined) ??
    connection.model<Membership>("WeddingMembership", membershipSchema);
  if (usesFixtureIndexes(connection)) {
    await Promise.all([weddings.init(), memberships.init()]);
  }
  return { connection, weddings, memberships };
}

export async function weddingStore() {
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
