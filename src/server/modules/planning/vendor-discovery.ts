import "server-only";
import { AuthError } from "@/server/auth/auth-errors";
import type { SessionIdentity } from "@/server/auth/auth-tokens";
import {
  placesAvailable,
  searchPlaces,
} from "@/server/integrations/google-places/search-places";
import { consume } from "@/server/modules/auth/auth-rate-limit";
import { requireWeddingAccess } from "@/server/modules/weddings/wedding-access";
import type { PlaceSearchInput } from "@/shared/contracts/place-discovery";
import { getPlanning } from "./planning-read";

export async function discoverVendors(
  identity: SessionIdentity,
  input: PlaceSearchInput,
) {
  const { wedding } = await requireWeddingAccess(identity.userId);
  if (!placesAvailable())
    throw new AuthError(
      503,
      "PLACES_UNAVAILABLE",
      "Vendor discovery is unavailable. You can still add vendors manually.",
    );
  const location = input.eventId
    ? (await getPlanning("events", identity.userId, input.eventId)).location
    : (input.location ?? wedding.location ?? undefined);
  if (
    !location ||
    (!location.city &&
      !(
        typeof location.latitude === "number" &&
        typeof location.longitude === "number"
      ))
  )
    throw new AuthError(
      422,
      "LOCATION_REQUIRED",
      "Choose a city, an event venue, or a wedding location to search near.",
    );
  const day = 86_400_000;
  const weddingLimit = wedding.limits?.dailyVendorSearches ?? 30;
  if (weddingLimit < 1)
    throw new AuthError(
      429,
      "RATE_LIMITED",
      "Vendor searches are disabled for this wedding.",
    );
  await consume("places-search", String(wedding._id), weddingLimit, day);
  await consume("places-search", "global", 2000, day);
  const result = await searchPlaces(
    input,
    location as NonNullable<PlaceSearchInput["location"]>,
  );
  if (
    String((await requireWeddingAccess(identity.userId)).wedding._id) !==
    String(wedding._id)
  )
    throw new AuthError(
      404,
      "NOT_FOUND",
      "This wedding workspace is unavailable.",
    );
  return result;
}
