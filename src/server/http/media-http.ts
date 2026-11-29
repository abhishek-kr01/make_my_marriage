import "server-only";
import { after, NextResponse, type NextRequest } from "next/server";
import type { ZodType } from "zod";
import { accessCookie } from "@/config/auth-config";
import { authenticatedAccount } from "@/server/modules/auth/auth-service";
import { invalidPlanning } from "@/server/modules/planning/planning-read";
import {
  changeGalleryLink,
  gallerySettings,
  limitGallery,
  saveGallerySettings,
} from "@/server/modules/media/gallery-access";
import {
  albumPhotos,
  deleteAlbum,
  editAlbum,
  getAlbum,
  guestAlbumCover,
  guestDownload,
  guestPhotos,
  guestThumbnail,
  listAlbums,
  mediaUsage,
  newAlbum,
  publicGallery,
  reportPhoto,
} from "@/server/modules/media/gallery-service";
import { processMediaJob } from "@/server/modules/media/media-jobs";
import { mediaDto } from "@/server/modules/media/media-projection";
import {
  beginUploads,
  deleteMedia,
  downloadMedia,
  finalizeMedia,
  guestUploadStatus,
  mediaStatus,
  type MediaActor,
} from "@/server/modules/media/media-service";
import {
  albumInput,
  albumPatch,
  albumPhotosQuery,
  albumQuery,
  downloadInput,
  finalizeInput,
  galleryPatch,
  guestUploadBatch,
  mediaDeleteQuery,
  photoQuery,
  profileUploadBatch,
  reportInput,
  uploadBatch,
} from "@/shared/contracts/media";
import { endpoint, parseInput } from "./auth-http";

const read = { mutation: false };
const data = (value: unknown, status = 200) =>
  NextResponse.json({ data: value }, { status });
const accepted = () => data({ state: "ACCEPTED" }, 202);
const account = (req: NextRequest) =>
  authenticatedAccount(req.cookies.get(accessCookie)?.value);
function query<T>(req: NextRequest, schema: ZodType<T>) {
  const params = [...req.nextUrl.searchParams];
  const value = schema.safeParse(Object.fromEntries(params));
  if (
    !value.success ||
    new Set(params.map(([key]) => key)).size !== params.length
  )
    throw invalidPlanning("Check the request and try again.");
  return value.data;
}
function route<P extends Record<string, string>>(
  handler: (req: NextRequest, params: P) => Promise<NextResponse>,
  mutation = true,
) {
  return (req: NextRequest, context: { params: Promise<P> }) =>
    endpoint(async (request) => handler(request, await context.params), {
      mutation,
    })(req);
}

export const albumsGet = endpoint(
  async (req) =>
    NextResponse.json(
      await listAlbums(
        (await account(req)).identity.userId,
        query(req, albumQuery),
      ),
    ),
  read,
);
export const albumsPost = endpoint(async (req) =>
  data(
    await newAlbum(
      (await account(req)).identity,
      await parseInput(req, albumInput),
    ),
    201,
  ),
);
export const albumGet = route<{ albumId: string }>(
  async (req, { albumId }) =>
    data(await getAlbum((await account(req)).identity.userId, albumId)),
  false,
);
export const albumEdit = route<{ albumId: string }>(async (req, { albumId }) =>
  data(
    await editAlbum(
      (await account(req)).identity,
      albumId,
      await parseInput(req, albumPatch),
    ),
  ),
);
export const albumDelete = route<{ albumId: string }>(
  async (req, { albumId }) => {
    await deleteAlbum(
      (await account(req)).identity,
      albumId,
      query(req, mediaDeleteQuery).expectedRevision,
    );
    return accepted();
  },
);
export const albumPhotosGet = route<{ albumId: string }>(
  async (req, { albumId }) =>
    NextResponse.json(
      await albumPhotos(
        (await account(req)).identity.userId,
        albumId,
        query(req, albumPhotosQuery),
      ),
    ),
  false,
);
export const gallerySettingsGet = endpoint(
  async (req) =>
    data(await gallerySettings((await account(req)).identity.userId)),
  read,
);
export const gallerySettingsEdit = endpoint(async (req) =>
  data(
    await saveGallerySettings(
      (await account(req)).identity,
      await parseInput(req, galleryPatch),
    ),
  ),
);
export const usageGet = endpoint(
  async (req) => data(await mediaUsage((await account(req)).identity.userId)),
  read,
);
export function galleryLink(action: "create" | "rotate" | "revoke") {
  return endpoint(async (req) => {
    const result = await changeGalleryLink(
      (await account(req)).identity,
      action,
    );
    return result
      ? data(result.data, action === "create" && result.created ? 201 : 200)
      : new NextResponse(null, { status: 204 });
  });
}

async function uploads(
  actor: MediaActor,
  items: Parameters<typeof beginUploads>[1],
) {
  const batch = await beginUploads(actor, items);
  return data(batch, batch.items.some((item) => item.grant) ? 201 : 200);
}

async function finalize(req: NextRequest, actor: MediaActor, id: string) {
  const input = await parseInput(req, finalizeInput);
  const { row, queued } = await finalizeMedia(actor, id, input.generation);
  if (queued)
    after(async () => {
      try {
        await processMediaJob(row._id);
      } catch (error) {
        console.error("Media processing deferred", {
          error: error instanceof Error ? error.name : "UnknownError",
        });
      }
    });
  return data(
    actor.kind === "guest" ? guestUploadStatus(row) : await mediaDto(row),
    row.status === "AVAILABLE" ? 200 : 202,
  );
}

export function uploadRoute(kind: "organizer" | "profile") {
  return endpoint(async (req) =>
    uploads(
      { kind, identity: (await account(req)).identity },
      (
        await parseInput(
          req,
          kind === "organizer" ? uploadBatch : profileUploadBatch,
          16_384,
        )
      ).items,
    ),
  );
}

export function mediaResource(kind: "organizer" | "profile") {
  const actor = async (req: NextRequest): Promise<MediaActor> => ({
    kind,
    identity: (await account(req)).identity,
  });
  return {
    get: route<{ assetId: string }>(
      async (req, { assetId }) =>
        data(await mediaStatus(await actor(req), assetId)),
      false,
    ),
    remove: route<{ assetId: string }>(async (req, { assetId }) => {
      await deleteMedia(
        await actor(req),
        assetId,
        query(req, mediaDeleteQuery).expectedRevision,
      );
      return accepted();
    }),
    finalize: route<{ assetId: string }>(async (req, { assetId }) =>
      finalize(req, await actor(req), assetId),
    ),
    download: route<{ assetId: string }>(async (req, { assetId }) =>
      data(
        await downloadMedia(
          await actor(req),
          assetId,
          (await parseInput(req, downloadInput)).variant,
        ),
      ),
    ),
  };
}

export const guestGalleryGet = route<{ token: string }>(
  async (_req, { token }) => {
    await limitGallery(token, "read");
    return data(await publicGallery(token));
  },
  false,
);
export const guestAlbumPhotosGet = route<{ token: string; albumId: string }>(
  async (req, { token, albumId }) => {
    await limitGallery(token, "read");
    return NextResponse.json(
      await guestPhotos(token, albumId, query(req, photoQuery)),
    );
  },
  false,
);
export const guestAlbumCoverGet = route<{ token: string; albumId: string }>(
  async (_req, { token, albumId }) => {
    await limitGallery(token, "read");
    return NextResponse.redirect((await guestAlbumCover(token, albumId)).url);
  },
  false,
);
export const guestThumbnailGet = route<{ token: string; assetId: string }>(
  async (_req, { token, assetId }) => {
    await limitGallery(token, "read");
    return NextResponse.redirect((await guestThumbnail(token, assetId)).url);
  },
  false,
);
export const guestAlbumsUpload = route<{ token: string; albumId: string }>(
  async (req, { token, albumId }) => {
    await limitGallery(token, "upload");
    const batch = await parseInput(req, guestUploadBatch, 16_384);
    return uploads(
      { kind: "guest", token },
      batch.items.map((item) => ({
        ...item,
        purpose: "GALLERY_PHOTO",
        albumId,
      })),
    );
  },
);
export const guestUploadGet = route<{ token: string; assetId: string }>(
  async (_req, { token, assetId }) => {
    await limitGallery(token, "status");
    return data(await mediaStatus({ kind: "guest", token }, assetId));
  },
  false,
);
export const guestUploadFinalize = route<{ token: string; assetId: string }>(
  async (req, { token, assetId }) => {
    await limitGallery(token, "finalize");
    return finalize(req, { kind: "guest", token }, assetId);
  },
);
export const guestPhotoDownload = route<{ token: string; assetId: string }>(
  async (_req, { token, assetId }) => {
    await limitGallery(token, "read");
    return data(await guestDownload(token, assetId));
  },
);
export const guestPhotoReport = route<{ token: string; assetId: string }>(
  async (req, { token, assetId }) => {
    await limitGallery(token, "report");
    await reportPhoto(token, assetId, await parseInput(req, reportInput));
    return accepted();
  },
);
