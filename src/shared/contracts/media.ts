import { z } from "zod";

export const imageTypes = ["image/jpeg", "image/png", "image/webp"] as const;
export const mediaPurposes = [
  "GALLERY_PHOTO",
  "WEDDING_COVER",
  "COUPLE_PHOTO",
  "EVENT_COVER",
  "WEBSITE_HERO",
  "RECEIPT",
  "PROFILE",
] as const;
export const mediaStatuses = [
  "UPLOADING",
  "PROCESSING",
  "AVAILABLE",
  "FAILED",
  "DELETING",
] as const;
export const mediaId = z.string().regex(/^[a-f\d]{24}$/i);
const revision = z.number().int().positive();
const text = (limit: number) => z.string().trim().min(1).max(limit);

export const albumInput = z.strictObject({
  name: text(120),
  description: text(1000).optional(),
  eventId: mediaId.optional(),
  guestVisible: z.boolean().optional(),
  guestUploadsEnabled: z.boolean().optional(),
});
export const albumPatch = albumInput.partial().extend({
  description: text(1000).nullable().optional(),
  eventId: mediaId.nullable().optional(),
  coverAssetId: mediaId.nullable().optional(),
  expectedRevision: revision,
});
export const galleryPatch = z
  .strictObject({
    galleryEnabled: z.boolean().optional(),
    guestUploadsEnabled: z.boolean().optional(),
  })
  .refine((value) => Object.keys(value).length > 0);
const uploadInfo = z.strictObject({
  filename: z.string().max(255),
  contentType: z.string().max(100),
  sizeBytes: z.number().int(),
});
export const uploadItem = uploadInfo.extend({
  purpose: z.enum(mediaPurposes),
  albumId: mediaId.optional(),
});
export const uploadBatch = z.strictObject({
  items: z.array(uploadItem).min(1).max(20),
});
export const profileUploadBatch = z.strictObject({
  items: z.array(uploadItem).length(1),
});
export const guestUploadBatch = z.strictObject({
  items: z.array(uploadInfo).min(1).max(20),
});
export const finalizeInput = z.strictObject({ generation: revision });
export const downloadInput = z.strictObject({
  variant: z.enum(["original", "thumbnail"]).default("original"),
});
export const reportInput = z.strictObject({
  category: z.enum(["UNWANTED_PHOTO", "SPAM", "PRIVACY", "OTHER"]),
  description: text(2000),
  contactEmail: z.email().max(254).optional(),
});
const limit = z.coerce.number().int().min(1).max(50).default(24);
export const albumQuery = z.strictObject({
  eventId: mediaId.optional(),
  page: z.coerce.number().int().min(1).max(1000).default(1),
  limit,
});
export const photoQuery = z.strictObject({
  cursor: z
    .string()
    .regex(/^\d{13}\.[a-f\d]{24}$/)
    .optional(),
  limit,
});
export const albumPhotosQuery = photoQuery.extend({
  status: z.enum(mediaStatuses).optional(),
});
export const mediaDeleteQuery = z.strictObject({
  expectedRevision: z.coerce.number().int().positive(),
});

export type UploadItem = z.output<typeof uploadItem>;
export type UploadGrant = {
  assetId: string;
  generation: number;
  method: "PUT";
  uploadUrl: string;
  requiredHeaders: Record<string, string>;
  expiresAt: string;
};
export type UploadResult = {
  items: {
    index: number;
    grant?: UploadGrant;
    error?: { code: string; message: string };
  }[];
};
export type AlbumDTO = {
  id: string;
  name: string;
  description?: string;
  eventId?: string;
  coverAssetId?: string;
  guestVisible: boolean;
  guestUploadsEnabled: boolean;
  lifecycle: "ACTIVE" | "DELETING";
  photoCount: number;
  coverUrl?: string;
  revision: number;
  createdAt: string;
  updatedAt: string;
};
export type MediaStatus = (typeof mediaStatuses)[number];
export type MediaDTO = {
  id: string;
  purpose: (typeof mediaPurposes)[number];
  albumId?: string;
  source: "ORGANIZER" | "GUEST";
  status: MediaStatus;
  originalFilename?: string;
  bytes?: number;
  contentType?: string;
  width?: number;
  height?: number;
  availableAt?: string;
  failureCode?: string;
  thumbnailUrl?: string;
  thumbnailExpiresAt?: string;
  revision: number;
  createdAt: string;
  updatedAt: string;
};
export type PublicPhoto = Required<
  Pick<MediaDTO, "id" | "thumbnailUrl" | "thumbnailExpiresAt" | "availableAt">
> &
  Pick<MediaDTO, "width" | "height">;
export type PublicAlbum = Pick<
  AlbumDTO,
  "id" | "name" | "description" | "photoCount" | "coverUrl"
> & {
  coverExpiresAt?: string;
  canUpload: boolean;
};
export type PublicGallery = {
  weddingTitle: string;
  couple: { partnerOneName: string; partnerTwoName: string };
  albums: PublicAlbum[];
  canUpload: boolean;
};
export type GallerySettings = {
  galleryEnabled: boolean;
  guestUploadsEnabled: boolean;
  linkStatus: "NONE" | "ACTIVE" | "REVOKED";
};
export type CursorPage<T> = {
  data: T[];
  meta: { limit: number; nextCursor: string | null; hasMore: boolean };
};
export type DownloadGrant = {
  url: string;
  expiresAt: string;
  filename: string;
  contentType: string;
};
export type UsageDTO = {
  limits: Record<string, number>;
  usage: {
    reservedMediaBytes: number;
    storedMediaBytes: number;
    reservedPhotoCount: number;
    storedPhotoCount: number;
  };
};
