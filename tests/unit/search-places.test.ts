import { afterEach, expect, test, vi } from "vitest";
import { searchPlaces } from "../../src/server/integrations/google-places/search-places";

vi.mock("server-only", () => ({}));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

test("uses a bounded Nearby request and exposes only the place projection", async () => {
  vi.stubEnv("GOOGLE_PLACES_API_KEY", "fixture-only");
  const fetch = vi.fn().mockResolvedValue(
    Response.json({
      places: [
        {
          id: "place_fixture_1",
          displayName: { text: "Example Florist" },
          formattedAddress: "Test city",
          websiteUri: "https://example.invalid",
          internationalPhoneNumber: "+91 99999 00000",
          rating: 4.5,
          userRatingCount: 8,
          attributions: [{ provider: "Example" }],
          unused: "not part of the projection",
        },
      ],
    }),
  );
  vi.stubGlobal("fetch", fetch);
  const result = await searchPlaces(
    { category: "Florists", radiusMeters: 5000 },
    {
      city: "Jaipur",
      countryCode: "IN",
      latitude: 26.9,
      longitude: 75.8,
    },
  );
  const [[url, request]] = fetch.mock.calls as [[string, RequestInit]];
  expect(url).toBe("https://places.googleapis.com/v1/places:searchNearby");
  expect(request.cache).toBe("no-store");
  expect(JSON.parse(String(request.body))).toMatchObject({
    maxResultCount: 20,
    locationRestriction: { circle: { radius: 5000 } },
  });
  expect(result).toMatchObject({
    provider: "GOOGLE_PLACES",
    attribution: "Google Maps",
    results: [
      {
        placeId: "place_fixture_1",
        name: "Example Florist",
        websiteUrl: "https://example.invalid",
        phone: "+91 99999 00000",
        attributions: ["Example"],
      },
    ],
  });
  expect(result.results[0]).not.toHaveProperty("unused");
});

test("uses city-aware Text Search and handles provider failures", async () => {
  vi.stubEnv("GOOGLE_PLACES_API_KEY", "fixture-only");
  const fetch = vi.fn().mockResolvedValue(new Response(null, { status: 503 }));
  vi.stubGlobal("fetch", fetch);
  await expect(
    searchPlaces(
      { category: "Catering", keyword: "vegetarian", radiusMeters: 10_000 },
      {
        city: "Jaipur",
        countryCode: "IN",
      },
    ),
  ).rejects.toMatchObject({ status: 503, code: "PLACES_UNAVAILABLE" });
  const [[url, request]] = fetch.mock.calls as [[string, RequestInit]];
  expect(url).toBe("https://places.googleapis.com/v1/places:searchText");
  expect(JSON.parse(String(request.body))).toEqual({
    textQuery: "vegetarian Catering in Jaipur",
    pageSize: 20,
  });
});
