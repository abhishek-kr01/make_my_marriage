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
          attributions: [
            {
              provider: "Example",
              providerUri: "https://example.invalid/attribution",
            },
            { provider: "Plain credit", providerUri: "javascript:alert(1)" },
          ],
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
        attributions: ["Example", "Plain credit"],
        attributionLinks: [
          { provider: "Example", url: "https://example.invalid/attribution" },
        ],
      },
    ],
  });
  expect(result.results[0]).not.toHaveProperty("unused");
  const maps = new URL(result.results[0].mapsUrl!);
  expect(maps.origin + maps.pathname).toBe(
    "https://www.google.com/maps/search/",
  );
  expect(maps.searchParams.get("query")).toBe("Example Florist, Test city");
  expect(maps.searchParams.get("query_place_id")).toBe("place_fixture_1");
});

test("opens the vendor coordinates and Place ID in Google Maps", async () => {
  vi.stubEnv("GOOGLE_PLACES_API_KEY", "fixture-only");
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(
      Response.json({
        places: [
          {
            id: "place_fixture_2",
            displayName: { text: "Example Photographer" },
            location: { latitude: 26.92, longitude: 75.82 },
          },
        ],
      }),
    ),
  );
  const result = await searchPlaces(
    { category: "Photography", radiusMeters: 5_000 },
    { city: "Jaipur", countryCode: "IN" },
  );
  const maps = new URL(result.results[0].mapsUrl!);
  expect(maps.searchParams.get("query")).toBe("26.92,75.82");
  expect(maps.searchParams.get("query_place_id")).toBe("place_fixture_2");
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

test.each([
  { category: "Photography" },
  { category: "constructor" },
  { category: "Photography", city: "Jaipur" },
])(
  "uses venue bias for Text Search ($category, city: $city)",
  async ({ category, city }) => {
    vi.stubEnv("GOOGLE_PLACES_API_KEY", " fixture-only ");
    const fetch = vi.fn().mockResolvedValue(Response.json({}));
    vi.stubGlobal("fetch", fetch);
    const result = await searchPlaces(
      { category, radiusMeters: 5_000 },
      { latitude: 26.9, longitude: 75.8, countryCode: "IN", city },
    );
    expect(result.results).toEqual([]);
    const [[url, request]] = fetch.mock.calls as [[string, RequestInit]];
    expect(url).toBe("https://places.googleapis.com/v1/places:searchText");
    expect(new Headers(request.headers).get("X-Goog-Api-Key")).toBe(
      "fixture-only",
    );
    expect(JSON.parse(String(request.body))).toEqual({
      textQuery: category,
      pageSize: 20,
      locationBias: {
        circle: { center: { latitude: 26.9, longitude: 75.8 }, radius: 5_000 },
      },
    });
  },
);
