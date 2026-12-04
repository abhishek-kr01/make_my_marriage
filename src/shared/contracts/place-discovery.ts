import { z } from "zod";
import { locationInput } from "./wedding";

export const placeSearchInput = z
  .strictObject({
    category: z.string().trim().min(1).max(80),
    keyword: z.string().trim().min(1).max(100).optional(),
    location: locationInput.optional(),
    eventId: z
      .string()
      .regex(/^[a-f\d]{24}$/i)
      .optional(),
    radiusMeters: z.number().int().min(1).max(50_000).default(10_000),
  })
  .refine(
    (input) => !(input.location && input.eventId),
    "Choose either an event location or a custom location.",
  );
export type PlaceSearchInput = z.output<typeof placeSearchInput>;
export type PlaceResult = {
  placeId: string;
  name: string;
  address?: string;
  latitude?: number;
  longitude?: number;
  rating?: number;
  reviewCount?: number;
  phone?: string;
  websiteUrl?: string;
  mapsUrl?: string;
  attributions?: string[];
  attributionLinks?: { provider: string; url: string }[];
};
