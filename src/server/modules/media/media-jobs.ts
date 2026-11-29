import "server-only";
import { randomUUID } from "node:crypto";
import type { Types } from "mongoose";
import { AuthError } from "@/server/auth/auth-errors";
import {
  privateStorageAvailable,
  readStoredImage,
  removeStoredImage,
  storeImage,
  StoredImageInvalid,
} from "@/server/integrations/r2/private-storage";
import { lockWedding } from "@/server/modules/organizers/organizer-members";
import {
  weddingStore,
  withinWeddingRetention,
} from "@/server/modules/weddings/wedding-store";
import { galleryWedding } from "./gallery-access";
import { activeAlbum } from "./gallery-service";
import { InvalidImage, normalizeImage } from "./image-processing";
import { deletionTime, mediaInUse, stagingGraceMs } from "./media-service";
import {
  mediaConflict,
  mediaMissing,
  mediaStore,
  type MediaRow,
  type MediaVariant,
} from "./media-store";

const leaseMs = 60_000;
const writeStartMarginMs = 5_000;
const writeSettleMs = 60_000;
const dayMs = 86_400_000;
const maxAttempts = 3;
const maxConcurrentJobs = 2;
let activeJobs = 0;

function retainedFailureTime(row: MediaRow) {
  return new Date(
    Math.max(
      row.upload.expiresAt.getTime() + stagingGraceMs,
      Date.now() + 120_000,
    ),
  );
}

export async function processMediaJob(id?: Types.ObjectId) {
  if (!privateStorageAvailable() || activeJobs >= maxConcurrentJobs)
    return false;
  activeJobs++;
  try {
    return await runMediaJob(id);
  } finally {
    activeJobs--;
  }
}

async function runMediaJob(id?: Types.ObjectId) {
  const { assets, connection, db } = await mediaStore();
  const { weddings } = await weddingStore();
  const now = new Date();
  const lease = randomUUID();
  await assets.updateOne(
    {
      ...(id && { _id: id }),
      status: "PROCESSING",
      "job.attempts": { $gte: maxAttempts },
      "job.expiresAt": { $lte: now },
    },
    {
      $set: {
        status: "FAILED",
        failureCode: "PROCESSING_FAILED",
        cleanupAfter: new Date(now.getTime() + 360_000),
        updatedAt: now,
      },
      $unset: { job: "" },
      $inc: { revision: 1 },
    },
  );
  const row = await assets.findOneAndUpdate(
    {
      ...(id && { _id: id }),
      status: "PROCESSING",
      "job.nextAt": { $lte: now },
      "job.attempts": { $lt: maxAttempts },
      $or: [
        { "job.expiresAt": { $exists: false } },
        { "job.expiresAt": { $lte: now } },
      ],
    },
    {
      $set: {
        "job.lease": lease,
        "job.expiresAt": new Date(now.getTime() + leaseMs),
      },
      $inc: { "job.attempts": 1, revision: 1 },
    },
    { sort: { "job.nextAt": 1 }, returnDocument: "after" },
  );
  if (!row) return false;
  const fence = {
    _id: row._id,
    status: "PROCESSING" as const,
    "job.lease": lease,
  };
  try {
    const bytes = await readStoredImage(
      row.upload.stagingKey,
      row.upload.expectedBytes,
    );
    const gallery = row.purpose === "GALLERY_PHOTO";
    const cover =
      row.purpose.endsWith("COVER") || row.purpose === "WEBSITE_HERO";
    const max = row.purpose === "PROFILE" ? 640 : cover ? 1800 : 2400;
    const image = await normalizeImage(
      bytes,
      row.upload.declaredContentType,
      max,
      cover ? 1400 : max,
      row.purpose === "RECEIPT" ? 88 : 82,
    );
    if (cover && image.data.length > 3 * 1024 * 1024) throw new InvalidImage();
    const thumb = gallery
      ? await normalizeImage(image.data, "image/webp", 480, 480, 76)
      : undefined;
    const root = row.weddingId
      ? `weddings/${row.weddingId}`
      : `users/${row.ownerUserId}`;
    const prefix = `${root}/media/${row._id}/${lease}`;
    const variant = (name: string, result: typeof image): MediaVariant => ({
      key: `${prefix}/${name}.webp`,
      bytes: result.data.length,
      contentType: "image/webp",
      width: result.info.width,
      height: result.info.height,
    });
    const original = variant("original", image);
    const thumbnail = thumb ? variant("thumbnail", thumb) : undefined;
    const keys = [original.key, ...(thumbnail ? [thumbnail.key] : [])];
    const leaseDeadline = now.getTime() + leaseMs;
    const allocated = await assets.updateOne(
      {
        ...fence,
        "job.expiresAt": { $gt: new Date(Date.now() + writeStartMarginMs) },
      },
      {
        $push: { cleanupKeys: { $each: keys } },
        $max: { writesSettleAt: new Date(leaseDeadline + writeSettleMs) },
        $inc: { revision: 1 },
      },
    );
    if (
      !allocated.matchedCount ||
      Date.now() + writeStartMarginMs >= leaseDeadline
    )
      return true;
    await Promise.all([
      storeImage(original.key, image.data),
      ...(thumbnail && thumb ? [storeImage(thumbnail.key, thumb.data)] : []),
    ]);

    await connection.transaction(async (session) => {
      const current = await assets.findOne(
        { ...fence, "job.expiresAt": { $gt: new Date() } },
        { session },
      );
      if (!current) return;
      const total = original.bytes + (thumbnail?.bytes ?? 0);
      if (row.weddingId) {
        const wedding =
          row.source === "GUEST" && row.upload.galleryGeneration !== undefined
            ? await galleryWedding(
                row.weddingId,
                row.upload.galleryGeneration,
                session,
              )
            : await weddings
                .findOne({ _id: row.weddingId, lifecycle: "ACTIVE" })
                .session(session)
                .lean();
        if (!wedding || !withinWeddingRetention(wedding)) throw mediaMissing();
        await lockWedding(wedding, session);
        if (row.albumId) {
          const album = await activeAlbum(
            row.weddingId,
            row.albumId,
            row.source === "GUEST",
            session,
          );
          if (
            row.source === "GUEST" &&
            (!wedding.settings?.guestUploadsEnabled ||
              !album.guestUploadsEnabled)
          )
            throw mediaMissing();
        }
        if (
          (wedding.usage?.storedMediaBytes ?? 0) +
            (wedding.usage?.reservedMediaBytes ?? 0) -
            row.quota.reservedBytes +
            total >
          (wedding.limits?.storageBytes ?? 2_000_000_000)
        )
          throw mediaConflict(
            "MEDIA_LIMIT",
            "This wedding has reached its storage quota.",
          );
        await weddings.updateOne(
          { _id: row.weddingId },
          {
            $inc: {
              "usage.reservedMediaBytes": -row.quota.reservedBytes,
              "usage.storedMediaBytes": total,
              "usage.reservedPhotoCount": row.quota.photoSlotReserved ? -1 : 0,
              "usage.storedPhotoCount": row.quota.photoSlotReserved ? 1 : 0,
            },
          },
          { session },
        );
      } else {
        const active = await db
          .collection("users")
          .findOne({ _id: row.ownerUserId, status: "ACTIVE" }, { session });
        if (!active) throw mediaMissing();
        if (total > 3 * 1024 * 1024) throw new InvalidImage();
      }
      const finished = new Date();
      await assets.updateOne(
        fence,
        {
          $set: {
            status: "AVAILABLE",
            variants: { original, ...(thumbnail && { thumbnail }) },
            quota: {
              reservedBytes: 0,
              accountedBytes: total,
              photoSlotReserved: false,
              photoSlotAccounted: row.quota.photoSlotReserved,
            },
            availableAt: finished,
            updatedAt: finished,
            ...(row.ownerType === "WEDDING" &&
              !gallery && {
                orphanCheckAt: new Date(finished.getTime() + dayMs),
              }),
            stagingCleanupAt: new Date(
              Math.max(
                finished.getTime(),
                row.upload.expiresAt.getTime() + stagingGraceMs,
              ),
            ),
          },
          $unset: { job: "", cleanupAfter: "", failureCode: "" },
          $pull: { cleanupKeys: { $in: keys } },
          $inc: { revision: 1 },
        },
        { session },
      );
    });
  } catch (error) {
    const failureCode =
      error instanceof InvalidImage || error instanceof StoredImageInvalid
        ? "INVALID_IMAGE"
        : error instanceof AuthError && error.status === 404
          ? "UPLOAD_ACCESS_ENDED"
          : error instanceof AuthError && error.code === "MEDIA_LIMIT"
            ? "MEDIA_LIMIT"
            : undefined;
    const tries = row.job?.attempts ?? maxAttempts;
    const failed = failureCode || tries >= maxAttempts;
    await assets.updateOne(
      fence,
      failed
        ? {
            $set: {
              status: "FAILED",
              failureCode: failureCode ?? "PROCESSING_FAILED",
              cleanupAfter: retainedFailureTime(row),
              updatedAt: new Date(),
            },
            $unset: { job: "" },
            $inc: { revision: 1 },
          }
        : {
            $set: { "job.nextAt": new Date(Date.now() + tries * 15_000) },
            $unset: { "job.lease": "", "job.expiresAt": "" },
          },
    );
  }
  return true;
}

async function deleteObjects(keys: (string | undefined)[]) {
  await Promise.all(
    [...new Set(keys.filter((key): key is string => !!key))].map(
      removeStoredImage,
    ),
  );
}

export async function cleanMedia() {
  if (!privateStorageAvailable()) return false;
  const { assets, albums, connection } = await mediaStore();
  const { weddings } = await weddingStore();
  const now = new Date();
  // A worker can lose its lease or time out before R2 finishes a started PUT.
  const settled = { $nor: [{ writesSettleAt: { $gt: now } }] };
  const album = await albums.findOne(
    { lifecycle: "DELETING" },
    { sort: { updatedAt: 1 } },
  );
  if (album) {
    const associated = { weddingId: album.weddingId, albumId: album._id };
    const photos = await assets
      .find({ ...associated, status: { $ne: "DELETING" } })
      .limit(10)
      .toArray();
    for (const photo of photos) {
      await assets.updateOne(
        { _id: photo._id, revision: photo.revision },
        {
          $set: {
            status: "DELETING",
            cleanupAfter: deletionTime(photo),
            deleteRequestedAt: now,
            updatedAt: now,
          },
          $inc: { revision: 1 },
        },
      );
    }
    if (
      !photos.length &&
      !(await assets.countDocuments(associated, { limit: 1 }))
    )
      await albums.deleteOne({ _id: album._id, lifecycle: "DELETING" });
  }

  const orphan = await assets.findOne(
    { status: "AVAILABLE", orphanCheckAt: { $lte: now } },
    { sort: { orphanCheckAt: 1 } },
  );
  if (orphan?.weddingId)
    await connection.transaction(async (session) => {
      const wedding = await weddings
        .findById(orphan.weddingId)
        .session(session)
        .lean();
      if (wedding?.lifecycle === "ACTIVE") await lockWedding(wedding, session);
      const used = await mediaInUse(orphan, session);
      await assets.updateOne(
        { _id: orphan._id, status: "AVAILABLE", revision: orphan.revision },
        used
          ? { $set: { orphanCheckAt: new Date(now.getTime() + dayMs) } }
          : {
              $set: {
                status: "DELETING",
                cleanupAfter: deletionTime(orphan),
                deleteRequestedAt: now,
              },
              $unset: { orphanCheckAt: "" },
              $inc: { revision: 1 },
            },
        { session },
      );
    });

  const ready = await assets.findOne({
    status: "AVAILABLE",
    stagingCleanupAt: { $lte: now },
    ...settled,
  });
  if (ready) {
    await deleteObjects([
      ready.upload.stagingKey,
      ...(ready.cleanupKeys ?? []),
    ]);
    await assets.updateOne(
      { _id: ready._id, status: "AVAILABLE", revision: ready.revision },
      {
        $unset: { stagingCleanupAt: "", cleanupKeys: "", writesSettleAt: "" },
      },
    );
  }

  const due = {
    cleanupAfter: { $lte: now },
    ...settled,
    $or: [
      {
        status: {
          $in: [
            "UPLOADING",
            "FAILED",
            "DELETING",
            "AVAILABLE",
          ] as MediaRow["status"][],
        },
      },
      { status: "PROCESSING" as const, job: { $exists: false } },
    ],
  };
  const row = await assets.findOne(due, { sort: { cleanupAfter: 1 } });
  if (row) {
    await deleteObjects([
      row.upload.stagingKey,
      row.variants?.original.key,
      row.variants?.thumbnail?.key,
      ...(row.cleanupKeys ?? []),
    ]);
    await connection.transaction(async (session) => {
      const deleted = await assets.deleteOne(
        { ...due, _id: row._id, revision: row.revision },
        { session },
      );
      if (deleted.deletedCount && row.weddingId)
        await weddings.updateOne(
          { _id: row.weddingId },
          {
            $inc: {
              "usage.reservedMediaBytes": -row.quota.reservedBytes,
              "usage.storedMediaBytes": -row.quota.accountedBytes,
              "usage.reservedPhotoCount": row.quota.photoSlotReserved ? -1 : 0,
              "usage.storedPhotoCount": row.quota.photoSlotAccounted ? -1 : 0,
            },
          },
          { session },
        );
    });
  }
  return Boolean(album || orphan || ready || row);
}
