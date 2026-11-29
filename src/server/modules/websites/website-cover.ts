import "server-only";
import { DeleteObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import { Types, type ClientSession } from "mongoose";
import {
  privateStorage as storage,
  privateStorageAvailable,
  readStoredImage,
  StoredImageInvalid,
  storageTimeout as timeout,
} from "@/server/integrations/r2/private-storage";
import { normalizeImage } from "@/server/modules/media/image-processing";
import { authUnavailable } from "@/server/auth/auth-errors";
import type { SessionIdentity } from "@/server/auth/auth-tokens";
import { organizerMutation } from "@/server/modules/organizers/organizer-members";
import {
  invalidPlanning,
  planningConflict,
} from "@/server/modules/planning/planning-read";
import { planningId } from "@/server/modules/planning/planning-store";
import { weddingStore } from "@/server/modules/weddings/wedding-store";
import { requireWeddingAccess } from "@/server/modules/weddings/wedding-access";
import {
  checkWebsiteRevision,
  websiteMissing,
  websiteStore,
  type WebsiteRow,
} from "./website-store";

export const coverLimitBytes = 3 * 1024 * 1024;
const types = ["image/jpeg", "image/png", "image/webp"];
export const coverUploadAvailable = privateStorageAvailable;
type CoverAsset = {
  _id: Types.ObjectId;
  weddingId: Types.ObjectId;
  ownerType: "WEDDING";
  purpose: "WEBSITE_HERO" | "WEDDING_COVER";
  source: "ORGANIZER";
  uploadedByUserId: Types.ObjectId;
  status: "PROCESSING" | "AVAILABLE" | "FAILED";
  upload: {
    stagingKey: string;
    expectedBytes: number;
    declaredContentType: string;
    expiresAt: Date;
    generation: number;
  };
  variants?: {
    original: {
      key: string;
      contentType: string;
      bytes: number;
      width?: number;
      height?: number;
    };
  };
  quota: {
    reservedBytes: number;
    accountedBytes: number;
    photoSlotReserved: boolean;
    photoSlotAccounted: boolean;
  };
  cleanupAfter?: Date;
  availableAt?: Date;
  revision: number;
  createdAt: Date;
  updatedAt: Date;
};
async function covers() {
  return (await websiteStore()).db.collection<CoverAsset>("media_assets");
}
export async function findCover(
  weddingId: Types.ObjectId,
  id: string,
  session?: ClientSession,
) {
  return (await covers()).findOne(
    {
      _id: planningId(id),
      weddingId,
      ownerType: "WEDDING",
      purpose: { $in: ["WEBSITE_HERO", "WEDDING_COVER"] },
      status: "AVAILABLE",
      cleanupAfter: { $exists: false },
      "variants.original.contentType": { $in: types },
      "variants.original.bytes": { $lte: coverLimitBytes },
    },
    { session },
  );
}

export async function retireWebsiteCover(
  weddingId: Types.ObjectId,
  id: string | undefined,
  session: ClientSession,
) {
  if (!id) return;
  await (
    await covers()
  ).updateOne(
    {
      _id: planningId(id),
      weddingId,
      purpose: "WEBSITE_HERO",
      status: "AVAILABLE",
    },
    [{ $set: { cleanupAfter: { $ifNull: ["$stagingCleanupAt", "$$NOW"] } } }],
    { session },
  );
}

async function cleanRetiredCovers(weddingId: Types.ObjectId) {
  const assets = await covers();
  const { connection, weddings } = await weddingStore();
  const filter = {
    weddingId,
    purpose: "WEBSITE_HERO" as const,
    cleanupAfter: { $lte: new Date() },
    "upload.stagingKey": { $not: /^staging\// },
  };
  const rows = await assets
    .find(filter)
    .sort({ cleanupAfter: 1 })
    .limit(2)
    .toArray();
  if (!rows.length) return;
  const { client, bucket } = storage();
  try {
    for (const row of rows) {
      const key = row.variants?.original.key;
      if (key) {
        try {
          await client.send(
            new DeleteObjectCommand({ Bucket: bucket, Key: key }),
            timeout(),
          );
        } catch {
          continue;
        }
      }
      await connection.transaction(async (session) => {
        const deleted = await assets.deleteOne(
          { ...filter, _id: row._id, revision: row.revision },
          { session },
        );
        if (deleted.deletedCount)
          await weddings.updateOne(
            { _id: weddingId },
            {
              $inc: {
                "usage.reservedMediaBytes": -row.quota.reservedBytes,
                "usage.storedMediaBytes": -row.quota.accountedBytes,
              },
            },
            { session },
          );
      });
    }
  } finally {
    client.destroy();
  }
}
export async function websiteCover(site: WebsiteRow) {
  if (!site.customization.heroAssetId || !coverUploadAvailable())
    throw websiteMissing();
  const asset = await findCover(site.weddingId, site.customization.heroAssetId);
  const object = asset?.variants?.original;
  if (!object) throw websiteMissing();
  try {
    const bytes = await readStoredImage(object.key, object.bytes);
    return { bytes, contentType: object.contentType };
  } catch (error) {
    if (error instanceof StoredImageInvalid) throw websiteMissing();
    throw error;
  }
}
async function normalize(bytes: Uint8Array, type: string) {
  if (!types.includes(type))
    throw invalidPlanning("Choose a JPEG, PNG or WebP cover image.");
  try {
    const result = await normalizeImage(bytes, type, 1800, 1400);
    if (result.data.length > coverLimitBytes)
      throw new Error("Processed image exceeded the limit");
    return result;
  } catch {
    throw invalidPlanning(
      "This image could not be processed. Choose a valid, still image.",
    );
  }
}
export async function uploadWebsiteCover(
  identity: SessionIdentity,
  revision: number,
  bytes: Uint8Array,
  type: string,
) {
  if (!coverUploadAvailable()) throw authUnavailable();
  const { wedding } = await requireWeddingAccess(identity.userId);
  const { data, info } = await normalize(bytes, type);
  await cleanRetiredCovers(wedding._id);
  const coverId = new Types.ObjectId();
  const { sites } = await websiteStore();
  const assets = await covers();
  const { connection, weddings } = await weddingStore();
  const reserved = await organizerMutation(
    identity,
    false,
    async ({ wedding }, session) => {
      const site = await sites.findOne({ weddingId: wedding._id }, { session });
      if (!site) throw websiteMissing();
      checkWebsiteRevision(site, revision);
      const currentBytes =
        (wedding.usage?.storedMediaBytes ?? 0) +
        (wedding.usage?.reservedMediaBytes ?? 0);
      if (
        currentBytes + data.length >
        (wedding.limits?.storageBytes ?? 2_000_000_000)
      )
        throw planningConflict(
          "MEDIA_LIMIT",
          "This image would exceed the wedding’s storage limit.",
        );
      const now = new Date();
      const object = {
        key: "weddings/" + wedding._id + "/website/" + coverId + ".webp",
        contentType: "image/webp",
        bytes: data.length,
        width: info.width,
        height: info.height,
      };
      await assets.insertOne(
        {
          _id: coverId,
          weddingId: wedding._id,
          ownerType: "WEDDING",
          purpose: "WEBSITE_HERO",
          source: "ORGANIZER",
          uploadedByUserId: planningId(identity.userId),
          status: "PROCESSING",
          upload: {
            stagingKey: object.key + ".pending",
            expectedBytes: data.length,
            declaredContentType: object.contentType,
            expiresAt: new Date(now.getTime() + 60_000),
            generation: 1,
          },
          variants: { original: object },
          quota: {
            reservedBytes: data.length,
            accountedBytes: 0,
            photoSlotReserved: false,
            photoSlotAccounted: false,
          },
          cleanupAfter: new Date(now.getTime() + 60_000),
          revision: 1,
          createdAt: now,
          updatedAt: now,
        },
        { session },
      );
      await weddings.updateOne(
        { _id: wedding._id },
        { $inc: { "usage.reservedMediaBytes": data.length } },
        { session },
      );
      return { weddingId: wedding._id, siteId: site._id, object };
    },
  );
  const { client, bucket } = storage();
  const scope = {
    _id: coverId,
    weddingId: reserved.weddingId,
    status: "PROCESSING" as const,
  };
  try {
    await client.send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: reserved.object.key,
        Body: data,
        ContentType: reserved.object.contentType,
        ContentLength: data.length,
      }),
      timeout(),
    );
    await organizerMutation(identity, false, async ({ wedding }, session) => {
      if (!wedding._id.equals(reserved.weddingId)) throw websiteMissing();
      const site = await sites.findOne(
        { _id: reserved.siteId, weddingId: wedding._id },
        { session },
      );
      if (!site) throw websiteMissing();
      checkWebsiteRevision(site, revision);
      const now = new Date();
      const changed = await assets.updateOne(
        { ...scope, cleanupAfter: { $gt: now } },
        {
          $set: {
            status: "AVAILABLE",
            availableAt: now,
            updatedAt: now,
            "quota.accountedBytes": data.length,
            "quota.reservedBytes": 0,
          },
          $unset: { cleanupAfter: "" },
          $inc: { revision: 1 },
        },
        { session },
      );
      if (!changed.matchedCount)
        throw planningConflict(
          "COVER_UNAVAILABLE",
          "The cover upload is no longer active.",
        );
      await sites.updateOne(
        { _id: site._id, weddingId: wedding._id },
        {
          $set: {
            "customization.heroAssetId": String(coverId),
            updatedAt: now,
          },
          $inc: { revision: 1 },
        },
        { session },
      );
      await weddings.updateOne(
        { _id: wedding._id },
        {
          $inc: {
            "usage.reservedMediaBytes": -data.length,
            "usage.storedMediaBytes": data.length,
          },
        },
        { session },
      );
      await retireWebsiteCover(
        wedding._id,
        site.customization.heroAssetId,
        session,
      );
    });
  } catch (error) {
    const failed = await connection.transaction(async (session) => {
      const now = new Date();
      const change = await assets.updateOne(
        scope,
        {
          $set: {
            status: "FAILED",
            cleanupAfter: now,
            updatedAt: now,
            "quota.reservedBytes": 0,
          },
          $inc: { revision: 1 },
        },
        { session },
      );
      if (change.matchedCount)
        await weddings.updateOne(
          { _id: reserved.weddingId },
          { $inc: { "usage.reservedMediaBytes": -data.length } },
          { session },
        );
      return Boolean(change.matchedCount);
    });
    if (failed)
      await client
        .send(
          new DeleteObjectCommand({ Bucket: bucket, Key: reserved.object.key }),
          timeout(),
        )
        .catch(() => {});
    throw error;
  } finally {
    client.destroy();
  }
}
