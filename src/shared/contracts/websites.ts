import { z } from "zod";
import { planningId, type EventDTO } from "./planning";

export const themeKeys = [
  "ROYAL_TRADITIONAL",
  "FLORAL_ROMANCE",
  "MODERN_MINIMAL",
] as const;
export const fontKeys = ["EDITORIAL", "CLASSIC", "MODERN"] as const;
export const siteVisibilities = ["INVITATION_ONLY", "PUBLIC"] as const;
export const streamVisibilities = [
  "INVITED_GUESTS",
  "PUBLISHED_WEBSITE",
] as const;
export const streamModes = ["LIVE", "RECORDING"] as const;

const themeDetails = [
  {
    key: "ROYAL_TRADITIONAL",
    name: "Royal Elegance",
    description: "Formal typography, fine gold borders, and warm ivory.",
    accent: "#722f43",
  },
  {
    key: "FLORAL_ROMANCE",
    name: "Soft Romance",
    description: "Blush tones and softly framed editorial details.",
    accent: "#803f56",
  },
  {
    key: "MODERN_MINIMAL",
    name: "Modern Minimal",
    description: "Clean typography, generous space, and crisp details.",
    accent: "#37413c",
  },
] as const;
export const websiteThemes = themeDetails.map((theme) => ({
  ...theme,
  previewUrl: "/website-themes/" + theme.key.toLowerCase().replaceAll("_", "-"),
  allowedFontKeys: fontKeys,
}));

export const sectionKeys = [
  "countdown",
  "events",
  "introduction",
  "rsvp",
  "gallery",
  "livestream",
  "contact",
] as const;
export const defaultSections = {
  countdown: true,
  events: true,
  introduction: true,
  rsvp: true,
  gallery: false,
  livestream: true,
  contact: false,
};
const sections = z.strictObject({
  countdown: z.boolean(),
  events: z.boolean(),
  introduction: z.boolean(),
  rsvp: z.boolean(),
  gallery: z.boolean(),
  livestream: z.boolean(),
  contact: z.boolean(),
});
const text = (max: number) => z.string().trim().min(1).max(max);
const contact = z
  .strictObject({
    name: text(100).optional(),
    phone: text(32)
      .regex(/^[+\d().\s-]+$/)
      .optional(),
    email: z.email().max(254).optional(),
  })
  .refine(
    (value) => Object.values(value).some(Boolean),
    "Enter at least one contact detail.",
  );
const colors = z
  .string()
  .regex(/^#[0-9a-f]{6}$/i, "Enter a six-digit hex color.");
const slugPattern = z
  .string()
  .min(3)
  .max(100)
  .regex(/^[a-z\d]+(?:-[a-z\d]+)*$/);
const reservedSlugs = new Set([
  "about",
  "admin",
  "api",
  "app",
  "assets",
  "auth",
  "dashboard",
  "help",
  "home",
  "invite",
  "new",
  "null",
  "privacy",
  "robots",
  "settings",
  "signup",
  "sitemap",
  "support",
  "terms",
  "undefined",
  "www",
]);
export const websiteSlug = slugPattern.refine(
  (value) => !reservedSlugs.has(value),
  "Choose a different website address.",
);
const fields = {
  slug: websiteSlug.optional(),
  theme: z.enum(themeKeys).optional(),
  visibility: z.enum(siteVisibilities).optional(),
};
const customization = z.strictObject({
  primaryColor: colors.optional(),
  fontKey: z.enum(fontKeys).optional(),
  heroAssetId: planningId.optional(),
  welcomeMessage: text(4000).optional(),
  coupleIntroduction: text(4000).optional(),
  sections: sections.partial().optional(),
  publicContact: contact.optional(),
});
export const revisionInput = z.strictObject({
  expectedRevision: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER),
});
export const websiteInput = z.strictObject({
  ...fields,
  customization: customization.optional(),
});
export const websitePatch = z
  .strictObject({
    ...fields,
    ...revisionInput.shape,
    customization: z
      .strictObject({
        primaryColor: colors.nullish(),
        fontKey: z.enum(fontKeys).nullish(),
        heroAssetId: planningId.nullish(),
        welcomeMessage: text(4000).nullish(),
        coupleIntroduction: text(4000).nullish(),
        publicContact: contact.nullish(),
        sections: sections.partial().optional(),
      })
      .optional(),
  })
  .refine(
    ({ customization, ...rest }) =>
      Object.keys(rest).some((key) => key !== "expectedRevision") ||
      Object.entries(customization ?? {}).some(
        ([key, value]) => key !== "sections" || Object.keys(value ?? {}).length,
      ),
    "Provide at least one change.",
  );

const streamFields = {
  title: text(120),
  description: text(2000).optional(),
  youtubeUrl: text(2048),
  mode: z.enum(streamModes).optional(),
  scheduledAt: z.iso.datetime({ offset: true }).optional(),
  enabled: z.boolean().optional(),
  visibility: z.enum(streamVisibilities).optional(),
};
export const streamInput = z.strictObject({
  eventId: planningId,
  ...streamFields,
});
export const streamPatch = z
  .strictObject({
    ...streamInput.omit({ eventId: true }).partial().shape,
    description: text(2000).nullish(),
    scheduledAt: z.iso.datetime({ offset: true }).nullish(),
    ...revisionInput.shape,
  })
  .refine(
    (data) => Object.keys(data).some((key) => key !== "expectedRevision"),
    "Provide at least one change.",
  );
const page = (fallback: string, max: number) =>
  z
    .string()
    .regex(/^[1-9]\d*$/)
    .default(fallback)
    .transform(Number)
    .pipe(z.number().int().max(max));
export const streamQuery = z.strictObject({
  eventId: planningId.optional(),
  page: page("1", 10000),
  limit: page("20", 100),
});

export type WebsiteInput = z.output<typeof websiteInput>;
export type WebsitePatch = z.output<typeof websitePatch>;
export type StreamInput = z.output<typeof streamInput>;
export type StreamPatch = z.output<typeof streamPatch>;
export type StreamFilters = z.output<typeof streamQuery>;
export type ThemeKey = (typeof themeKeys)[number];
export type WebsiteStatus = "DRAFT" | "PUBLISHED" | "UNPUBLISHED";
export type WebsiteCustomization = Omit<
  z.output<typeof customization>,
  "sections"
> & { sections: typeof defaultSections };
export type WebsiteDto = {
  id: string;
  revision: number;
  createdAt: string;
  updatedAt: string;
  slug: string;
  theme: ThemeKey;
  visibility: (typeof siteVisibilities)[number];
  status: WebsiteStatus;
  customization: WebsiteCustomization;
  publishedAt?: string;
};
export type StreamDto = {
  id: string;
  revision: number;
  createdAt: string;
  updatedAt: string;
  eventId: string;
  title: string;
  description?: string;
  youtubeVideoId: string;
  mode: (typeof streamModes)[number];
  scheduledAt?: string;
  enabled: boolean;
  visibility: (typeof streamVisibilities)[number];
};
export type PublicStream = Pick<
  StreamDto,
  "eventId" | "title" | "description" | "mode" | "scheduledAt"
> & { watchUrl: string; embedUrl: string };
export type PublicEvent = Pick<
  EventDTO,
  | "id"
  | "name"
  | "status"
  | "description"
  | "localStartDate"
  | "localEndDate"
  | "startsAt"
  | "endsAt"
  | "location"
  | "dressCode"
>;
export type PublicWebsite = {
  slug: string;
  theme: ThemeKey;
  weddingTitle: string;
  couple: { partnerOneName: string; partnerTwoName: string };
  weddingDate?: string;
  timezone: string;
  primaryColor?: string;
  fontKey?: (typeof fontKeys)[number];
  heroUrl?: string;
  welcomeMessage?: string;
  coupleIntroduction?: string;
  sections: typeof defaultSections;
  events: PublicEvent[];
  livestreams: PublicStream[];
  contact?: z.output<typeof contact>;
  rsvpAvailable: boolean;
  galleryAvailable: boolean;
};
