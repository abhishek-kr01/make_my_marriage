import "server-only";
import { Types, type ClientSession } from "mongoose";
import { AuthError, authUnavailable } from "@/server/auth/auth-errors";
import type { SessionIdentity } from "@/server/auth/auth-tokens";
import {
  privateStorageAvailable,
  signUpload,
  storedSize,
} from "@/server/integrations/r2/private-storage";
import { guardAccountMutation } from "@/server/modules/auth/auth-service";
import { consume } from "@/server/modules/auth/auth-rate-limit";
import {
  lockWedding,
  organizerMutation,
} from "@/server/modules/organizers/organizer-members";
import { requireWeddingAccess } from "@/server/modules/weddings/wedding-access";
import {
  weddingStore,
  type WeddingRecord,
} from "@/server/modules/weddings/wedding-store";
import {
  imageTypes,
  type UploadItem,
  type UploadResult,
} from "@/shared/contracts/media";
import { galleryCredential } from "./gallery-access";
import { activeAlbum } from "./gallery-service";
import { mediaDownload, mediaDto, safeFilename } from "./media-projection";
import {
  checkMediaRevision,
  mediaConflict,
  mediaMissing,
  mediaObjectId,
  mediaStore,
  type MediaRow,
} from "./media-store";

export type MediaActor =
  | { kind: "organizer" | "profile"; identity: SessionIdentity }
  | { kind: "guest"; token: string };
type MediaScope = {
  wedding?: WeddingRecord;
  userId?: Types.ObjectId;
  generation?: number;
};

export const uploadSeconds = 300;
export const stagingGraceMs = 60_000;
const megabyte = 1024 * 1024;

async function readScope(actor: MediaActor): Promise<MediaScope> {
  if (actor.kind === "guest") {
    const { wedding, link } = await galleryCredential(actor.token);
    return { wedding, generation: link.generation };
  }
  const userId = mediaObjectId(actor.identity.userId);
  if (actor.kind === "profile") return { userId };
  const { wedding } = await requireWeddingAccess(userId);
  return { wedding, userId };
}

async function mutate<T>(
  actor: MediaActor,
  run: (scope: MediaScope, session: ClientSession) => Promise<T>,
) {
  if (actor.kind === "organizer") {
    return organizerMutation(actor.identity, false, ({ wedding }, session) =>
      run({ wedding, userId: mediaObjectId(actor.identity.userId) }, session),
    );
  }
  const { connection } = await weddingStore();
  return connection.transaction(async (session) => {
    if (actor.kind === "guest") {
      const { wedding, link } = await galleryCredential(actor.token, session);
      await lockWedding(wedding, session);
      return run({ wedding, generation: link.generation }, session);
    }
    await guardAccountMutation(actor.identity, session);
    return run({ userId: mediaObjectId(actor.identity.userId) }, session);
  });
}

function assetFilter(scope: MediaScope) {
  return scope.wedding
    ? { weddingId: scope.wedding._id, ownerType: "WEDDING" as const }
    : {
        ownerUserId: scope.userId,
        ownerType: "USER" as const,
        purpose: "PROFILE" as const,
      };
}

async function scopedAsset(
  scope: MediaScope,
  id: string,
  guestUpload: boolean,
  session?: ClientSession,
) {
  const { assets } = await mediaStore();
  const asset = await assets.findOne(
    {
      _id: mediaObjectId(id),
      ...assetFilter(scope),
      ...(guestUpload && {
        source: "GUEST",
        purpose: "GALLERY_PHOTO",
        "upload.galleryGeneration": scope.generation,
      }),
    },
    { session },
  );
  if (
    !asset ||
    asset.status === "DELETING" ||
    (asset.cleanupAfter && asset.status === "AVAILABLE")
  )
    throw mediaMissing();
  if (asset.albumId && scope.wedding)
    await activeAlbum(scope.wedding._id, asset.albumId, guestUpload, session);
  return asset;
}

function fileLimit(purpose: UploadItem["purpose"]) {
  if (
    purpose === "WEBSITE_HERO" ||
    purpose === "WEDDING_COVER" ||
    purpose === "PROFILE"
  )
    return 3 * megabyte;
  return (purpose === "RECEIPT" ? 8 : 15) * megabyte;
}

function validItem(item: UploadItem, actor: MediaActor) {
  if (
    (actor.kind === "profile") !== (item.purpose === "PROFILE") ||
    (actor.kind === "guest" && item.purpose !== "GALLERY_PHOTO") ||
    (item.purpose === "GALLERY_PHOTO") !== !!item.albumId
  )
    throw mediaMissing();
  if (!imageTypes.some((type) => type === item.contentType))
    throw new AuthError(
      400,
      "UNSUPPORTED_IMAGE",
      "Choose a JPEG, PNG or WebP image.",
    );
  if (item.sizeBytes <= 0 || item.sizeBytes > fileLimit(item.purpose))
    throw new AuthError(
      400,
      "INVALID_IMAGE_SIZE",
      `Choose an image up to ${fileLimit(item.purpose) / megabyte} MB.`,
    );
  if (!item.filename.trim())
    throw new AuthError(400, "VALIDATION_ERROR", "Choose a file with a name.");
}

async function checkUploadAlbum(
  scope: MediaScope,
  id: Types.ObjectId,
  session?: ClientSession,
) {
  if (!scope.wedding) throw mediaMissing();
  const guest = scope.generation !== undefined;
  const album = await activeAlbum(scope.wedding._id, id, guest, session);
  if (
    guest &&
    (!scope.wedding.settings?.guestUploadsEnabled || !album.guestUploadsEnabled)
  )
    throw new AuthError(
      403,
      "UPLOADS_DISABLED",
      "Photo uploads are unavailable for this album.",
    );
}

export async function beginUploads(
  actor: MediaActor,
  items: UploadItem[],
): Promise<UploadResult> {
  if (!privateStorageAvailable()) throw authUnavailable();
  const known = await readScope(actor);
  if (actor.kind !== "guest")
    await consume("media-upload", actor.identity.userId, 35);
  const results: UploadResult["items"] = [];
  const { assets } = await mediaStore();
  const { weddings } = await weddingStore();
  for (const [index, item] of items.entries()) {
    try {
      validItem(item, actor);
      const id = new Types.ObjectId();
      const albumId = item.albumId ? mediaObjectId(item.albumId) : undefined;
      const now = new Date();
      const expiresAt = new Date(now.getTime() + uploadSeconds * 1000);
      const root = known.wedding
        ? `weddings/${known.wedding._id}`
        : `users/${known.userId}`;
      const stagingKey = `staging/${root}/${id}`;
      const url = await signUpload(stagingKey, item.contentType, uploadSeconds);
      await mutate(actor, async (scope, session) => {
        if (String(scope.wedding?._id) !== String(known.wedding?._id))
          throw mediaMissing();
        if (albumId) await checkUploadAlbum(scope, albumId, session);
        const photo = item.purpose === "GALLERY_PHOTO";
        const reserved = item.sizeBytes + (photo ? 512 * 1024 : 0);
        if (scope.wedding) {
          const { usage, limits } = scope.wedding;
          if (
            (usage?.storedMediaBytes ?? 0) +
              (usage?.reservedMediaBytes ?? 0) +
              reserved >
              (limits?.storageBytes ?? 2_000_000_000) ||
            (photo &&
              (usage?.storedPhotoCount ?? 0) +
                (usage?.reservedPhotoCount ?? 0) >=
                (limits?.maxPhotos ?? 5000))
          )
            throw mediaConflict(
              "MEDIA_LIMIT",
              "This wedding has reached its photo or storage quota.",
            );
          await weddings.updateOne(
            { _id: scope.wedding._id },
            {
              $inc: {
                "usage.reservedMediaBytes": reserved,
                "usage.reservedPhotoCount": photo ? 1 : 0,
              },
            },
            { session },
          );
        } else if (
          (await assets.countDocuments(assetFilter(scope), { session })) >= 3
        ) {
          throw mediaConflict(
            "MEDIA_LIMIT",
            "Remove an unused profile image before adding another.",
          );
        }
        await assets.insertOne(
          {
            _id: id,
            ownerType: scope.wedding ? "WEDDING" : "USER",
            ...(scope.wedding && { weddingId: scope.wedding._id }),
            ...(!scope.wedding && { ownerUserId: scope.userId }),
            ...(scope.userId && { uploadedByUserId: scope.userId }),
            ...(albumId && { albumId }),
            purpose: item.purpose,
            source: actor.kind === "guest" ? "GUEST" : "ORGANIZER",
            originalFilename: safeFilename(item.filename),
            status: "UPLOADING",
            upload: {
              stagingKey,
              expectedBytes: item.sizeBytes,
              declaredContentType: item.contentType,
              expiresAt,
              generation: 1,
              ...(scope.generation !== undefined && {
                galleryGeneration: scope.generation,
              }),
            },
            quota: {
              reservedBytes: reserved,
              accountedBytes: 0,
              photoSlotReserved: photo,
              photoSlotAccounted: false,
            },
            cleanupAfter: new Date(expiresAt.getTime() + stagingGraceMs),
            revision: 1,
            createdAt: now,
            updatedAt: now,
          },
          { session },
        );
      });
      results.push({
        index,
        grant: {
          assetId: String(id),
          generation: 1,
          method: "PUT",
          uploadUrl: url,
          requiredHeaders: { "Content-Type": item.contentType },
          expiresAt: expiresAt.toISOString(),
        },
      });
    } catch (error) {
      if (!(error instanceof AuthError) || error.status >= 500) throw error;
      results.push({
        index,
        error: { code: error.code, message: error.message },
      });
    }
  }
  return { items: results };
}

export async function finalizeMedia(
  actor: MediaActor,
  id: string,
  generation: number,
) {
  const guest = actor.kind === "guest";
  const current = await scopedAsset(await readScope(actor), id, guest);
  if (current.upload.generation !== generation) throw mediaMissing();
  if (current.status !== "UPLOADING") return { row: current, queued: false };
  if (current.upload.expiresAt <= new Date())
    throw mediaConflict(
      "UPLOAD_EXPIRED",
      "This upload expired. Select the file again.",
    );
  const length = await storedSize(current.upload.stagingKey);
  if (length === null)
    throw mediaConflict(
      "UPLOAD_NOT_FOUND",
      "The file has not arrived. Finish uploading and try again.",
    );
  const { assets } = await mediaStore();
  return mutate(actor, async (scope, session) => {
    const asset = await scopedAsset(scope, id, guest, session);
    if (asset.upload.generation !== generation) throw mediaMissing();
    if (asset.status !== "UPLOADING") return { row: asset, queued: false };
    if (asset.upload.expiresAt <= new Date())
      throw mediaConflict(
        "UPLOAD_EXPIRED",
        "This upload expired. Select the file again.",
      );
    if (guest && asset.albumId)
      await checkUploadAlbum(scope, asset.albumId, session);
    const validSize =
      length === asset.upload.expectedBytes &&
      length <= fileLimit(asset.purpose);
    const now = new Date();
    const updated = await assets.findOneAndUpdate(
      { _id: asset._id, status: "UPLOADING" },
      {
        $set: {
          status: validSize ? "PROCESSING" : "FAILED",
          ...(validSize
            ? { job: { nextAt: now, attempts: 0 } }
            : { failureCode: "INVALID_IMAGE_SIZE" }),
          updatedAt: now,
        },
        $inc: { revision: 1 },
      },
      { session, returnDocument: "after" },
    );
    if (!updated) throw mediaMissing();
    return { row: updated, queued: validSize };
  });
}

export const guestUploadStatus = (row: MediaRow) => ({
  id: String(row._id),
  status: row.status,
  failureCode: row.failureCode,
});
export async function mediaStatus(actor: MediaActor, id: string) {
  const row = await scopedAsset(
    await readScope(actor),
    id,
    actor.kind === "guest",
  );
  return actor.kind === "guest" ? guestUploadStatus(row) : mediaDto(row, true);
}

export async function downloadMedia(
  actor: MediaActor,
  id: string,
  variant: "original" | "thumbnail",
) {
  if (actor.kind === "guest") throw mediaMissing();
  return mediaDownload(
    await scopedAsset(await readScope(actor), id, false),
    variant,
  );
}

export async function mediaInUse(asset: MediaRow, session: ClientSession) {
  const { db } = await mediaStore();
  if (!asset.weddingId)
    return !!(
      asset.ownerUserId &&
      (await db
        .collection("users")
        .findOne(
          { _id: asset.ownerUserId, profileAssetId: asset._id },
          { session, projection: { _id: 1 } },
        ))
    );
  const filter = { weddingId: asset.weddingId };
  const projection = { projection: { _id: 1 }, session };
  if (asset.purpose === "RECEIPT")
    return !!(await db
      .collection("expenses")
      .findOne({ ...filter, receiptAssetId: asset._id }, projection));
  if (asset.purpose === "EVENT_COVER")
    return !!(await db
      .collection("events")
      .findOne({ ...filter, coverAssetId: asset._id }, projection));
  if (asset.purpose === "COUPLE_PHOTO" || asset.purpose === "WEDDING_COVER") {
    if (
      await db.collection("weddings").findOne(
        {
          _id: asset.weddingId,
          [asset.purpose === "COUPLE_PHOTO" ? "coupleAssetId" : "coverAssetId"]:
            asset._id,
        },
        projection,
      )
    )
      return true;
  }
  return (
    (asset.purpose === "WEBSITE_HERO" || asset.purpose === "WEDDING_COVER") &&
    !!(await db
      .collection("wedding_websites")
      .findOne(
        { ...filter, "customization.heroAssetId": String(asset._id) },
        projection,
      ))
  );
}

export function deletionTime(row: MediaRow) {
  return new Date(
    Math.max(
      Date.now(),
      row.upload.expiresAt.getTime() + stagingGraceMs,
      row.job?.expiresAt?.getTime() ?? 0,
      row.writesSettleAt?.getTime() ?? 0,
    ),
  );
}

export async function deleteMedia(
  actor: MediaActor,
  id: string,
  revision: number,
) {
  if (actor.kind === "guest") throw mediaMissing();
  const { albums, assets } = await mediaStore();
  await mutate(actor, async (scope, session) => {
    const row = await scopedAsset(scope, id, false, session);
    checkMediaRevision(row, revision);
    if (await mediaInUse(row, session))
      throw mediaConflict(
        "MEDIA_IN_USE",
        "Detach this file from the record before deleting it.",
      );
    if (row.albumId)
      await albums.updateOne(
        { _id: row.albumId, weddingId: row.weddingId, coverAssetId: row._id },
        {
          $unset: { coverAssetId: "" },
          $inc: { revision: 1 },
          $set: { updatedAt: new Date() },
        },
        { session },
      );
    const now = new Date();
    await assets.updateOne(
      { _id: row._id },
      {
        $set: {
          status: "DELETING",
          updatedAt: now,
          deleteRequestedAt: now,
          cleanupAfter: deletionTime(row),
        },
        $inc: { revision: 1 },
      },
      { session },
    );
  });
}
