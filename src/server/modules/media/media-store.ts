import { usesFixtureIndexes } from "@/server/database/connection";
import "server-only";
import { Types, type Connection } from "mongoose";
import { AuthError, authUnavailable } from "@/server/auth/auth-errors";
import { weddingStore } from "@/server/modules/weddings/wedding-store";
import { privateMediaMigration } from "@/server/database/migrations/007-private-media.mjs";
import type { MediaDTO, MediaStatus } from "@/shared/contracts/media";

type Id = Types.ObjectId;
type Timestamps = {
  _id: Id;
  createdAt: Date;
  updatedAt: Date;
  revision: number;
};
export type AlbumRow = Timestamps & {
  weddingId: Id;
  createdByUserId: Id;
  name: string;
  description?: string;
  eventId?: Id;
  coverAssetId?: Id;
  guestVisible: boolean;
  guestUploadsEnabled: boolean;
  lifecycle: "ACTIVE" | "DELETING";
};
export type GalleryLinkRow = {
  _id: Id;
  weddingId: Id;
  tokenDigest: string;
  encryptedToken: string;
  keyVersion: string;
  credentialVersion: number;
  generation: number;
  status: "ACTIVE" | "REVOKED";
  issuedAt: Date;
  revokedAt?: Date;
  expiresAt?: Date;
};
export type MediaVariant = {
  key: string;
  bytes: number;
  contentType: string;
  width?: number;
  height?: number;
};
export type MediaRow = Timestamps & {
  ownerType: "WEDDING" | "USER";
  ownerUserId?: Id;
  weddingId?: Id;
  uploadedByUserId?: Id;
  albumId?: Id;
  purpose: MediaDTO["purpose"];
  source: MediaDTO["source"];
  originalFilename?: string;
  status: MediaStatus;
  upload: {
    stagingKey: string;
    expectedBytes: number;
    declaredContentType: string;
    expiresAt: Date;
    generation: number;
    galleryGeneration?: number;
  };
  variants?: { original: MediaVariant; thumbnail?: MediaVariant };
  quota: {
    reservedBytes: number;
    accountedBytes: number;
    photoSlotReserved: boolean;
    photoSlotAccounted: boolean;
  };
  job?: { nextAt: Date; attempts: number; lease?: string; expiresAt?: Date };
  cleanupKeys?: string[];
  writesSettleAt?: Date;
  stagingCleanupAt?: Date;
  cleanupAfter?: Date;
  availableAt?: Date;
  failureCode?: string;
  deleteRequestedAt?: Date;
  orphanCheckAt?: Date;
};
export type AbuseRow = {
  weddingId?: Id;
  assetId?: Id;
  category: string;
  description: string;
  contactEmail?: string;
  status: "OPEN" | "RESOLVED" | "DISMISSED";
  createdAt: Date;
  updatedAt?: Date;
  resolutionCode?: string;
  purgeAt?: Date;
};

async function initialize(connection: Connection) {
  const db = connection.db;
  if (!db) throw authUnavailable();
  if (!usesFixtureIndexes(connection)) {
    if (
      !(await db
        .collection<{ _id: string }>("schema_migrations")
        .findOne({ _id: privateMediaMigration.id }))
    )
      throw authUnavailable();
  } else {
    for (const [name, indexes] of Object.entries(
      privateMediaMigration.collections,
    ))
      await db.collection(name).createIndexes(indexes);
  }
  return {
    db,
    connection,
    albums: db.collection<AlbumRow>("albums"),
    links: db.collection<GalleryLinkRow>("gallery_access_links"),
    assets: db.collection<MediaRow>("media_assets"),
    reports: db.collection<AbuseRow>("abuse_reports"),
  };
}
const stores = new WeakMap<Connection, ReturnType<typeof initialize>>();
export async function mediaStore() {
  const { connection } = await weddingStore();
  let ready = stores.get(connection);
  if (!ready) {
    ready = initialize(connection).catch((error: unknown) => {
      stores.delete(connection);
      throw error;
    });
    stores.set(connection, ready);
  }
  return ready;
}

export const mediaMissing = () =>
  new AuthError(404, "NOT_FOUND", "This media or gallery is unavailable.");
export const mediaConflict = (code: string, message: string) =>
  new AuthError(409, code, message);
export function mediaObjectId(value: string) {
  if (!/^[a-f\d]{24}$/i.test(value)) throw mediaMissing();
  return new Types.ObjectId(value);
}
export function checkMediaRevision(
  row: { revision: number },
  expected: number,
) {
  if (row.revision !== expected)
    throw mediaConflict(
      "REVISION_CONFLICT",
      "This record changed. Load the latest version and try again.",
    );
}
