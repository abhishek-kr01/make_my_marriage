import "server-only";
import { z } from "zod";
import { AuthError } from "@/server/auth/auth-errors";
import type {
  PlaceResult,
  PlaceSearchInput,
} from "@/shared/contracts/place-discovery";

const supportedTypes: Record<string, string> = {
  "wedding venues": "event_venue",
  venues: "event_venue",
  venue: "event_venue",
  catering: "catering_service",
  florist: "florist",
  florists: "florist",
  photographer: "photographer",
  photography: "photographer",
  beauty: "beauty_salon",
  "makeup and styling": "beauty_salon",
  transport: "car_rental",
  accommodation: "hotel",
  hotels: "hotel",
};
const responseSchema = z.object({
  places: z
    .array(
      z.object({
        id: z.string().regex(/^[A-Za-z0-9_-]{1,255}$/),
        displayName: z.object({ text: z.string() }),
        formattedAddress: z.string().optional(),
        location: z
          .object({ latitude: z.number(), longitude: z.number() })
          .optional(),
        rating: z.number().min(0).max(5).optional(),
        userRatingCount: z.number().int().nonnegative().optional(),
        internationalPhoneNumber: z
          .string()
          .regex(/^[+\d().\s-]{4,40}$/)
          .optional()
          .catch(undefined),
        websiteUri: z
          .url({ protocol: /^https$/ })
          .optional()
          .catch(undefined),
        googleMapsUri: z
          .url({ protocol: /^https$/, hostname: /^maps\.google\.com$/ })
          .optional()
          .catch(undefined),
        attributions: z.array(z.object({ provider: z.string() })).optional(),
      }),
    )
    .max(20)
    .default([]),
});

export function placesAvailable() {
  return Boolean(process.env.GOOGLE_PLACES_API_KEY?.trim());
}

export async function searchPlaces(
  input: PlaceSearchInput,
  location: NonNullable<PlaceSearchInput["location"]>,
) {
  const key = process.env.GOOGLE_PLACES_API_KEY;
  if (!key)
    throw new AuthError(
      503,
      "PLACES_UNAVAILABLE",
      "Vendor discovery is unavailable. You can still add vendors manually.",
    );
  const center =
    location.latitude !== undefined && location.longitude !== undefined
      ? { latitude: location.latitude, longitude: location.longitude }
      : undefined;
  const type = supportedTypes[input.category.toLowerCase()];
  const nearby = !!(type && center && !input.keyword);
  const circle = { center, radius: input.radiusMeters };
  const city = [location.city, location.district, location.state]
    .filter(Boolean)
    .join(", ");
  const body = nearby
    ? {
        includedTypes: [type],
        maxResultCount: 20,
        locationRestriction: { circle },
      }
    : {
        textQuery: [input.keyword, input.category, city && "in " + city]
          .filter(Boolean)
          .join(" "),
        pageSize: 20,
        ...(center && { locationBias: { circle } }),
      };
  const fields = [
    "id",
    "displayName",
    "formattedAddress",
    "location",
    "rating",
    "userRatingCount",
    "internationalPhoneNumber",
    "websiteUri",
    "googleMapsUri",
    "attributions",
  ];
  try {
    const response = await fetch(
      "https://places.googleapis.com/v1/places:" +
        (nearby ? "searchNearby" : "searchText"),
      {
        method: "POST",
        cache: "no-store",
        signal: AbortSignal.timeout(6500),
        headers: {
          "Content-Type": "application/json",
          "X-Goog-Api-Key": key,
          "X-Goog-FieldMask": fields
            .map((field) => "places." + field)
            .join(","),
        },
        body: JSON.stringify(body),
      },
    );
    if (!response.ok) throw new Error("Places request failed");
    const { places } = responseSchema.parse(await response.json());
    const results: PlaceResult[] = places.map((place) => ({
      placeId: place.id,
      name: place.displayName.text,
      address: place.formattedAddress,
      latitude: place.location?.latitude,
      longitude: place.location?.longitude,
      rating: place.rating,
      reviewCount: place.userRatingCount,
      phone: place.internationalPhoneNumber,
      websiteUrl: place.websiteUri,
      mapsUrl: place.googleMapsUri,
      attributions: place.attributions?.map(({ provider }) => provider),
    }));
    return {
      results,
      attribution: "Google Maps",
      provider: "GOOGLE_PLACES" as const,
    };
  } catch {
    throw new AuthError(
      503,
      "PLACES_UNAVAILABLE",
      "Vendor discovery is unavailable right now. Try again or add a vendor manually.",
    );
  }
}
