import "server-only";
import { Types, type ClientSession, type mongo } from "mongoose";
import type { z } from "zod";
import type { SessionIdentity } from "@/server/auth/auth-tokens";
import { organizerMutation } from "@/server/modules/organizers/organizer-members";
import { requireWeddingAccess } from "@/server/modules/weddings/wedding-access";
import { planningRow } from "@/server/modules/planning/planning-store";
import type {
  albumInput,
  albumPatch,
  albumPhotosQuery,
  photoQuery,
  reportInput,
  AlbumDTO,
} from "@/shared/contracts/media";
import { galleryCredential } from "./gallery-access";
import { mediaDownload, mediaDto, publicPhoto } from "./media-projection";
import {
  checkMediaRevision,
  mediaConflict,
  mediaMissing,
  mediaObjectId,
  mediaStore,
  type AlbumRow,
  type MediaRow,
} from "./media-store";

type Id = Types.ObjectId;
type AlbumInput = z.output<typeof albumInput>;

export async function activeAlbum(
  weddingId: Id,
  id: Id,
  guest = false,
  session?: ClientSession,
) {
  const { albums } = await mediaStore();
  const row = await albums.findOne(
    {
      _id: id,
      weddingId,
      lifecycle: "ACTIVE",
      ...(guest && { guestVisible: true }),
    },
    { session },
  );
  if (!row) throw mediaMissing();
  return row;
}

async function albumContents(row: AlbumRow) {
  const { assets } = await mediaStore();
  const filter = {
    weddingId: row.weddingId,
    albumId: row._id,
    status: "AVAILABLE" as const,
  };
  const [photoCount, cover] =
    row.lifecycle === "ACTIVE"
      ? await Promise.all([
          assets.countDocuments(filter),
          row.coverAssetId
            ? assets.findOne({ ...filter, _id: row.coverAssetId })
            : null,
        ])
      : ([0, null] as const);
  return {
    photoCount,
    cover: cover?.variants?.thumbnail
      ? await mediaDownload(cover, "thumbnail", false)
      : undefined,
  };
}

async function albumDto(row: AlbumRow): Promise<AlbumDTO> {
  const { photoCount, cover } = await albumContents(row);
  return {
    id: String(row._id),
    name: row.name,
    description: row.description,
    eventId: row.eventId?.toString(),
    coverAssetId: row.coverAssetId?.toString(),
    coverUrl: cover?.url,
    guestVisible: row.guestVisible,
    guestUploadsEnabled: row.guestUploadsEnabled,
    lifecycle: row.lifecycle,
    photoCount,
    revision: row.revision,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function listAlbums(
  userId: string,
  query: { eventId?: string; limit: number; page: number },
) {
  const { wedding } = await requireWeddingAccess(userId);
  const { albums } = await mediaStore();
  const filter = {
    weddingId: wedding._id,
    ...(query.eventId && { eventId: mediaObjectId(query.eventId) }),
  };
  const [rows, total] = await Promise.all([
    albums
      .find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip((query.page - 1) * query.limit)
      .limit(query.limit)
      .toArray(),
    albums.countDocuments(filter),
  ]);
  return {
    data: await Promise.all(rows.map(albumDto)),
    meta: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.ceil(total / query.limit),
    },
  };
}

export async function getAlbum(userId: string, id: string) {
  const { wedding } = await requireWeddingAccess(userId);
  return albumDto(await activeAlbum(wedding._id, mediaObjectId(id)));
}

export async function newAlbum(identity: SessionIdentity, input: AlbumInput) {
  const { db, albums } = await mediaStore();
  const row = await organizerMutation(
    identity,
    false,
    async ({ wedding }, session) => {
      if (
        (await albums.countDocuments(
          { weddingId: wedding._id },
          { session },
        )) >= (wedding.limits?.maxAlbums ?? 30)
      )
        throw mediaConflict(
          "ALBUM_LIMIT",
          "This wedding has reached its album limit.",
        );
      const event = input.eventId
        ? await planningRow(db, "events", wedding._id, input.eventId, session)
        : null;
      const now = new Date();
      const row: AlbumRow = {
        _id: new Types.ObjectId(),
        weddingId: wedding._id,
        createdByUserId: mediaObjectId(identity.userId),
        name: input.name,
        description: input.description,
        ...(event && { eventId: event._id }),
        guestVisible: input.guestVisible ?? false,
        guestUploadsEnabled: input.guestUploadsEnabled ?? false,
        lifecycle: "ACTIVE",
        revision: 1,
        createdAt: now,
        updatedAt: now,
      };
      await albums.insertOne(row, { session });
      return row;
    },
  );
  return albumDto(row);
}

export async function editAlbum(
  identity: SessionIdentity,
  id: string,
  input: z.output<typeof albumPatch>,
) {
  const { db, albums, assets } = await mediaStore();
  const row = await organizerMutation(
    identity,
    false,
    async ({ wedding }, session) => {
      const current = await activeAlbum(
        wedding._id,
        mediaObjectId(id),
        false,
        session,
      );
      checkMediaRevision(current, input.expectedRevision);
      const set: Partial<AlbumRow> = { updatedAt: new Date() };
      const unset: Record<string, ""> = {};
      if (input.name !== undefined) set.name = input.name;
      if (input.guestVisible !== undefined)
        set.guestVisible = input.guestVisible;
      if (input.guestUploadsEnabled !== undefined)
        set.guestUploadsEnabled = input.guestUploadsEnabled;
      if (input.description === null) unset.description = "";
      else if (input.description !== undefined)
        set.description = input.description;
      if (input.eventId === null) unset.eventId = "";
      else if (input.eventId)
        set.eventId = (
          await planningRow(db, "events", wedding._id, input.eventId, session)
        )._id;
      if (input.coverAssetId === null) unset.coverAssetId = "";
      else if (input.coverAssetId) {
        const cover = await assets.findOne(
          {
            _id: mediaObjectId(input.coverAssetId),
            weddingId: wedding._id,
            albumId: current._id,
            status: "AVAILABLE",
          },
          { session },
        );
        if (!cover) throw mediaMissing();
        set.coverAssetId = cover._id;
      }
      const saved = await albums.findOneAndUpdate(
        { _id: current._id, revision: current.revision },
        { $set: set, $unset: unset, $inc: { revision: 1 } },
        { returnDocument: "after", session },
      );
      if (!saved) throw mediaMissing();
      return saved;
    },
  );
  return albumDto(row);
}

export async function deleteAlbum(
  identity: SessionIdentity,
  id: string,
  revision: number,
) {
  const { albums } = await mediaStore();
  await organizerMutation(identity, false, async ({ wedding }, session) => {
    const row = await activeAlbum(
      wedding._id,
      mediaObjectId(id),
      false,
      session,
    );
    checkMediaRevision(row, revision);
    await albums.updateOne(
      { _id: row._id },
      {
        $set: { lifecycle: "DELETING", updatedAt: new Date() },
        $inc: { revision: 1 },
      },
      { session },
    );
  });
}

async function photoRows(
  filter: mongo.Filter<MediaRow>,
  { cursor, limit }: z.output<typeof photoQuery>,
) {
  const { assets } = await mediaStore();
  if (cursor) {
    const [timestamp, id] = cursor.split(".");
    const date = new Date(Number(timestamp));
    filter.$or = [
      { createdAt: { $lt: date } },
      { createdAt: date, _id: { $lt: mediaObjectId(id) } },
    ];
  }
  const data = await assets
    .find(filter)
    .sort({ createdAt: -1, _id: -1 })
    .limit(limit + 1)
    .toArray();
  const hasMore = data.length > limit;
  if (hasMore) data.pop();
  const last = data.at(-1);
  return {
    data,
    meta: {
      limit,
      hasMore,
      nextCursor:
        hasMore && last ? `${last.createdAt.getTime()}.${last._id}` : null,
    },
  };
}

export async function albumPhotos(
  userId: string,
  id: string,
  query: z.output<typeof albumPhotosQuery>,
) {
  const { wedding } = await requireWeddingAccess(userId);
  const album = await activeAlbum(wedding._id, mediaObjectId(id));
  const page = await photoRows(
    {
      weddingId: wedding._id,
      albumId: album._id,
      status: query.status ?? "AVAILABLE",
    },
    query,
  );
  return {
    ...page,
    data: await Promise.all(page.data.map((asset) => mediaDto(asset, true))),
  };
}

export async function publicGallery(token: string) {
  const { wedding } = await galleryCredential(token);
  const { albums } = await mediaStore();
  const rows = await albums
    .find({ weddingId: wedding._id, lifecycle: "ACTIVE", guestVisible: true })
    .sort({ createdAt: -1 })
    .limit(wedding.limits?.maxAlbums ?? 30)
    .toArray();
  const uploadsEnabled = wedding.settings?.guestUploadsEnabled ?? false;
  const visibleAlbums = await Promise.all(
    rows.map(async (row) => {
      const { photoCount, cover } = await albumContents(row);
      return {
        id: String(row._id),
        name: row.name,
        description: row.description,
        photoCount,
        canUpload: uploadsEnabled && row.guestUploadsEnabled,
        coverUrl: cover?.url,
        coverExpiresAt: cover?.expiresAt,
      };
    }),
  );
  return {
    weddingTitle: wedding.title,
    couple: wedding.couple,
    albums: visibleAlbums,
    canUpload: visibleAlbums.some((album) => album.canUpload),
  };
}

export async function guestPhotos(
  token: string,
  id: string,
  query: z.output<typeof photoQuery>,
) {
  const { wedding } = await galleryCredential(token);
  const album = await activeAlbum(wedding._id, mediaObjectId(id), true);
  const page = await photoRows(
    { weddingId: wedding._id, albumId: album._id, status: "AVAILABLE" },
    query,
  );
  return { ...page, data: await Promise.all(page.data.map(publicPhoto)) };
}

async function visiblePhoto(token: string, id: string) {
  const { wedding } = await galleryCredential(token);
  const { assets } = await mediaStore();
  const asset = await assets.findOne({
    _id: mediaObjectId(id),
    weddingId: wedding._id,
    purpose: "GALLERY_PHOTO",
    status: "AVAILABLE",
  });
  if (!asset?.albumId) throw mediaMissing();
  await activeAlbum(wedding._id, asset.albumId, true);
  return { wedding, asset };
}

export async function guestDownload(token: string, id: string) {
  return mediaDownload((await visiblePhoto(token, id)).asset, "original");
}

export async function guestThumbnail(token: string, id: string) {
  return mediaDownload(
    (await visiblePhoto(token, id)).asset,
    "thumbnail",
    false,
  );
}

export async function guestAlbumCover(token: string, id: string) {
  const { wedding } = await galleryCredential(token);
  const album = await activeAlbum(wedding._id, mediaObjectId(id), true);
  if (!album.coverAssetId) throw mediaMissing();
  const { assets } = await mediaStore();
  const asset = await assets.findOne({
    _id: album.coverAssetId,
    weddingId: wedding._id,
    albumId: album._id,
    purpose: "GALLERY_PHOTO",
    status: "AVAILABLE",
  });
  if (!asset) throw mediaMissing();
  return mediaDownload(asset, "thumbnail", false);
}

export async function reportPhoto(
  token: string,
  id: string,
  input: z.output<typeof reportInput>,
) {
  const { wedding, asset } = await visiblePhoto(token, id);
  const { reports } = await mediaStore();
  await reports.insertOne({
    weddingId: wedding._id,
    assetId: asset._id,
    ...input,
    status: "OPEN",
    createdAt: new Date(),
  });
}

export async function mediaUsage(userId: string) {
  const { wedding } = await requireWeddingAccess(userId);
  return {
    limits: {
      ...wedding.limits,
      maxAlbums: wedding.limits?.maxAlbums ?? 30,
      maxPhotos: wedding.limits?.maxPhotos ?? 5000,
      storageBytes: wedding.limits?.storageBytes ?? 2_000_000_000,
    },
    usage: {
      reservedMediaBytes: wedding.usage?.reservedMediaBytes ?? 0,
      storedMediaBytes: wedding.usage?.storedMediaBytes ?? 0,
      reservedPhotoCount: wedding.usage?.reservedPhotoCount ?? 0,
      storedPhotoCount: wedding.usage?.storedPhotoCount ?? 0,
    },
  };
}
