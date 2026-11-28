import { z } from "zod";

export const defaultWeddingTimezone = "Asia/Kolkata";

const text = (max: number) => z.string().trim().min(1).max(max);
const mapsUrl = z.url({
  protocol: /^https$/,
  hostname:
    /^(?:(?:www|maps)\.google\.(?:com|co\.in|co\.uk)|maps\.app\.goo\.gl|goo\.gl)$/,
});
export const locationInput = z
  .strictObject({
    venueName: text(120).optional(),
    addressLine1: text(200).optional(),
    addressLine2: text(200).optional(),
    locality: text(100).optional(),
    city: text(100).optional(),
    district: text(100).optional(),
    state: text(100).optional(),
    postalCode: text(20).optional(),
    countryCode: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z]{2}$/)
      .default("IN"),
    latitude: z.number().min(-90).max(90).optional(),
    longitude: z.number().min(-180).max(180).optional(),
    googlePlaceId: text(255).optional(),
    mapsUrl: mapsUrl.max(2048).optional(),
  })
  .refine(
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

export const weddingDatePatch = z.strictObject({
  weddingDate: weddingDateInput.nullable(),
});
export type WeddingInput = z.output<typeof weddingInput>;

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
