import "server-only";
import { signDownload } from "@/server/integrations/r2/private-storage";
import type { MediaDTO, PublicPhoto } from "@/shared/contracts/media";
import { mediaMissing, type MediaRow } from "./media-store";

const downloadSeconds = 180;

export function safeFilename(filename: string) {
  return (
    filename
      .trim()
      .replace(/[^a-zA-Z0-9._ -]/g, "_")
      .slice(0, 150) || "photo"
  );
}

export async function mediaDownload(
  asset: MediaRow,
  variant: "original" | "thumbnail",
  attach = true,
) {
  const object =
    asset.status === "AVAILABLE" ? asset.variants?.[variant] : undefined;
  if (!object) throw mediaMissing();
  const filename =
    (safeFilename(asset.originalFilename ?? "photo").replace(/\.[^.]*$/, "") ||
      "photo") +
    (object.contentType === "image/webp"
      ? ".webp"
      : object.contentType === "image/png"
        ? ".png"
        : ".jpg");
  return {
    expiresAt: new Date(Date.now() + downloadSeconds * 1000).toISOString(),
    url: await signDownload(
      object.key,
      downloadSeconds,
      attach ? filename : undefined,
    ),
    filename,
    contentType: object.contentType,
  };
}

export async function mediaDto(
  row: MediaRow,
  preview = false,
): Promise<MediaDTO> {
  const original = row.variants?.original;
  const thumbnail =
    preview && row.status === "AVAILABLE" && row.variants?.thumbnail
      ? await mediaDownload(row, "thumbnail", false)
      : undefined;
  return {
    id: String(row._id),
    purpose: row.purpose,
    albumId: row.albumId?.toString(),
    source: row.source,
    status: row.status,
    originalFilename: row.originalFilename,
    bytes: original?.bytes,
    contentType: original?.contentType,
    width: original?.width,
    height: original?.height,
    availableAt: row.availableAt?.toISOString(),
    failureCode: row.failureCode,
    thumbnailUrl: thumbnail?.url,
    thumbnailExpiresAt: thumbnail?.expiresAt,
    revision: row.revision,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function publicPhoto(row: MediaRow): Promise<PublicPhoto> {
  const thumbnail = await mediaDownload(row, "thumbnail", false);
  return {
    id: String(row._id),
    thumbnailUrl: thumbnail.url,
    thumbnailExpiresAt: thumbnail.expiresAt,
    availableAt: (row.availableAt ?? row.createdAt).toISOString(),
    width: row.variants?.original.width,
    height: row.variants?.original.height,
  };
}
