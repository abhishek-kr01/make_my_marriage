import { usesFixtureIndexes } from "@/server/database/connection";
import "server-only";
import type { Connection, Types } from "mongoose";
import { AuthError, authUnavailable } from "@/server/auth/auth-errors";
import { weddingWebsiteMigration } from "@/server/database/migrations/006-wedding-website.mjs";
import { weddingStore } from "@/server/modules/weddings/wedding-store";
import type { WebsiteDto, StreamDto } from "@/shared/contracts/websites";

type Stored = {
  _id: Types.ObjectId;
  weddingId: Types.ObjectId;
  revision: number;
  createdAt: Date;
  updatedAt: Date;
};
export type WebsiteRow = Stored &
  Pick<
    WebsiteDto,
    "slug" | "theme" | "visibility" | "status" | "customization"
  > & { publishedAt?: Date };
export type StreamRow = Stored &
  Omit<
    StreamDto,
    "id" | "revision" | "createdAt" | "updatedAt" | "eventId" | "scheduledAt"
  > & {
    eventId: Types.ObjectId;
    createdByUserId: Types.ObjectId;
    scheduledAt?: Date;
  };

async function initialize(connection: Connection) {
  const db = connection.db;
  if (!db) throw authUnavailable();
  if (!usesFixtureIndexes(connection)) {
    if (
      !(await db
        .collection<{ _id: string }>("schema_migrations")
        .findOne({ _id: weddingWebsiteMigration.id }))
    )
      throw authUnavailable();
  } else {
    for (const [name, indexes] of Object.entries(
      weddingWebsiteMigration.collections,
    ))
      await db.collection(name).createIndexes(indexes);
  }
  return {
    db,
    sites: db.collection<WebsiteRow>("wedding_websites"),
    streams: db.collection<StreamRow>("livestreams"),
  };
}

const stores = new WeakMap<Connection, ReturnType<typeof initialize>>();
export async function websiteStore() {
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
export function websiteMissing() {
  return new AuthError(
    404,
    "NOT_FOUND",
    "This wedding website is unavailable.",
  );
}
export function streamMissing() {
  return new AuthError(404, "NOT_FOUND", "This livestream is unavailable.");
}
export function checkWebsiteRevision(
  row: { revision: number },
  expectedRevision: number,
) {
  if (row.revision !== expectedRevision)
    throw new AuthError(
      409,
      "REVISION_CONFLICT",
      "This record changed. Load the latest revision before saving.",
    );
}
