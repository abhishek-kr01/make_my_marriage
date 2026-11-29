import { z } from "zod";
import { passwordConfirmation } from "./auth-input";

export const accountStatus = z.enum(["ACTIVE", "SUSPENDED", "DELETING"]);
export const weddingLifecycle = accountStatus;
export const weddingStatus = z.enum(["PLANNING", "COMPLETED"]);
export const abuseStatus = z.enum(["OPEN", "RESOLVED", "DISMISSED"]);
export const abuseCategory = z.enum([
  "UNWANTED_PHOTO",
  "SPAM",
  "PRIVACY",
  "OTHER",
]);
const code = z
  .string()
  .trim()
  .regex(/^[A-Za-z0-9_-]{2,64}$/);
export const suspendInput = passwordConfirmation.extend({ reasonCode: code });
export const resolveAbuseInput = z.strictObject({
  status: z.enum(["RESOLVED", "DISMISSED"]),
  resolutionCode: code,
});
const page = z.coerce.number().int().min(1).max(10_000).default(1);
const limit = z.coerce.number().int().min(1).max(100).default(30);
export const accountFilters = z.strictObject({
  page,
  limit,
  status: accountStatus.optional(),
});
export const weddingFilters = z.strictObject({
  page,
  limit,
  status: weddingStatus.optional(),
  lifecycle: weddingLifecycle.optional(),
});
export const abuseFilters = z.strictObject({
  page,
  limit,
  status: abuseStatus.optional(),
  category: abuseCategory.optional(),
});
export const platformUsageQuery = z.strictObject({
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
});

export const platformLimitCaps = {
  maxOrganizers: 10,
  maxEvents: 30,
  maxTasks: 500,
  maxExpenses: 1000,
  maxVendors: 100,
  maxGuests: 500,
  maxAlbums: 30,
  maxPhotos: 5000,
  storageBytes: 2_000_000_000,
  dailyWeddingEmails: 500,
  dailyVendorSearches: 30,
} as const;
const quotaShape = Object.fromEntries(
  Object.entries(platformLimitCaps).map(([field, max]) => [
    field,
    z
      .number()
      .int()
      .min(field === "maxOrganizers" ? 1 : 0)
      .max(max)
      .optional(),
  ]),
) as Record<keyof typeof platformLimitCaps, z.ZodOptional<z.ZodNumber>>;
export const platformLimitsInput = z
  .strictObject({
    ...quotaShape,
    bulkEmailEnabled: z.boolean().optional(),
    retentionUntil: z.iso.datetime({ offset: true }).nullable().optional(),
  })
  .refine(
    (value) => Object.keys(value).length > 0,
    "Enter a limit or setting to update.",
  );

export type PlatformAccount = {
  id: string;
  email: string;
  status: z.output<typeof accountStatus>;
  createdAt: string;
};
export type PlatformWedding = {
  id: string;
  status: z.output<typeof weddingStatus>;
  lifecycle: z.output<typeof weddingLifecycle>;
  createdAt: string;
  retentionUntil?: string;
  bulkEmailEnabled: boolean;
  limits: Record<string, number>;
  usage: Record<string, number>;
};
export type PlatformAbuseReport = {
  id: string;
  weddingId?: string;
  assetId?: string;
  category: string;
  description: string;
  contactEmail?: string;
  status: z.output<typeof abuseStatus>;
  resolutionCode?: string;
  createdAt: string;
};
export type PlatformUsage = {
  mediaBytes: number;
  emailAccepted: number;
  vendorSearches: number;
  jobFailures: number;
  asOf: string;
};
