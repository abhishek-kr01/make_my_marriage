import { z } from "zod";

export const defaultWeddingTimezone = "Asia/Kolkata";

const text = (max: number) => z.string().trim().min(1).max(max);
const mapsUrl = z.url({
  protocol: /^https$/,
  hostname:
    /^(?:(?:www|maps)\.google\.(?:com|co\.in|co\.uk)|maps\.app\.goo\.gl|goo\.gl)$/,
});
const countryCodeInput = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z]{2}$/);
const locationFields = z.strictObject({
  venueName: text(120).optional(),
  addressLine1: text(200).optional(),
  addressLine2: text(200).optional(),
  locality: text(100).optional(),
  city: text(100).optional(),
  district: text(100).optional(),
  state: text(100).optional(),
  postalCode: text(20).optional(),
  countryCode: countryCodeInput.default("IN"),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
  googlePlaceId: text(255).optional(),
  mapsUrl: mapsUrl.max(2048).optional(),
});
export const locationInput = locationFields.refine(
  ({ latitude, longitude }) => (latitude == null) === (longitude == null),
  {
    message: "Enter latitude and longitude together.",
    path: ["latitude"],
  },
);

export const weddingDateInput = z.iso.date();
const timezoneInput = z
  .string()
  .trim()
  .max(100)
  .refine((value) => {
    if (value !== "UTC" && !value.includes("/")) return false;
    try {
      new Intl.DateTimeFormat("en", { timeZone: value });
      return true;
    } catch {
      return false;
    }
  }, "Choose a valid time zone.");

export const weddingInput = z.strictObject({
  title: text(120),
  couple: z.strictObject({
    partnerOneName: text(100),
    partnerTwoName: text(100),
  }),
  weddingDate: weddingDateInput.optional(),
  timezone: timezoneInput.default(defaultWeddingTimezone),
  location: locationInput.optional(),
  tradition: text(120).optional(),
  description: text(2000).optional(),
  estimatedGuestCount: z.number().int().nonnegative().optional(),
});

const asset = z
  .string()
  .regex(/^[a-f\d]{24}$/i)
  .nullable()
  .optional();
export const weddingDatePatch = z.strictObject({
  weddingDate: weddingDateInput.nullable(),
});
export const weddingPatch = z
  .strictObject({
    title: weddingInput.shape.title.optional(),
    couple: weddingInput.shape.couple.optional(),
    weddingDate: weddingDatePatch.shape.weddingDate.optional(),
    timezone: timezoneInput.optional(),
    location: locationFields
      .partial()
      .extend({
        city: text(100).nullable().optional(),
        countryCode: countryCodeInput.optional(),
      })
      .refine(
        ({ latitude, longitude }) => (latitude == null) === (longitude == null),
        {
          message: "Enter latitude and longitude together.",
          path: ["latitude"],
        },
      )
      .nullable()
      .optional(),
    tradition: text(120).nullable().optional(),
    description: text(2000).nullable().optional(),
    estimatedGuestCount: z.number().int().nonnegative().nullable().optional(),
    coverAssetId: asset,
    coupleAssetId: asset,
  })
  .refine((value) => Object.keys(value).length > 0, "Enter a change to save.");

const categoryNames = z
  .array(text(80))
  .max(30)
  .transform((values) => [
    ...new Map(values.map((name) => [name.toLowerCase(), name])).values(),
  ]);
export const weddingSettingsPatch = z
  .strictObject({
    rsvpDeadlineAt: z.iso.datetime({ offset: true }).nullable().optional(),
    defaultAdditionalGuests: z.number().int().min(0).max(50).optional(),
    customExpenseCategories: categoryNames.optional(),
    customVendorCategories: categoryNames.optional(),
    customGuestCategories: categoryNames.optional(),
  })
  .refine((value) => Object.keys(value).length > 0, "Enter a change to save.");

export type WeddingInput = z.output<typeof weddingInput>;
export type WeddingPatch = z.output<typeof weddingPatch>;
export type WeddingSettingsPatch = z.output<typeof weddingSettingsPatch>;

export type WeddingDTO = WeddingInput & {
  id: string;
  createdAt: string;
  updatedAt: string;
  status: "PLANNING" | "COMPLETED";
  completedAt?: string;
  retentionUntil?: string;
  coverAssetId?: string;
  coupleAssetId?: string;
  settings: {
    currency: "INR";
    rsvpDeadlineAt?: string;
    defaultAdditionalGuests: number;
    customExpenseCategories: string[];
    customVendorCategories: string[];
    customGuestCategories: string[];
    galleryEnabled: boolean;
    guestUploadsEnabled: boolean;
    bulkEmailEnabled: boolean;
  };
};
