"use client";

import { notify } from "@/components/notifications";

import { useState, type FormEvent } from "react";
import Image from "next/image";
import Link from "next/link";
import { MapPin, Search } from "lucide-react";
import { GuestDialog } from "@/features/guests/guest-dialog";
import { mediaRequest } from "@/features/media/media-client";
import { primary, secondary } from "@/features/organizers/organizer-client";
import { WorkspacePageHeader } from "@/features/weddings/workspace-page-header";
import type { PlaceResult } from "@/shared/contracts/place-discovery";

const field =
  "field-control mt-1 block w-full rounded-md border bg-card px-3 py-2";

export function VendorDiscovery({
  configured,
  categories,
  city,
  events,
}: {
  configured: boolean;
  categories: string[];
  city?: string;
  events: { id: string; name: string }[];
}) {
  const [searchResult, setSearchResult] = useState<{
    category: string;
    matches: PlaceResult[];
  }>();
  const [category, setCategory] = useState(categories[0]);
  const [selected, setSelected] = useState<PlaceResult>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [eventId, setEventId] = useState("");
  const [cityInput, setCityInput] = useState("");
  const [position, setPosition] = useState<{
    latitude: number;
    longitude: number;
  }>();
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState("");
  const matches = searchResult?.matches;

  async function run(work: () => Promise<void>) {
    setError("");

    setBusy(true);
    try {
      await work();
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : "The request could not be completed.",
      );
    } finally {
      setBusy(false);
    }
  }
  function useCurrentLocation() {
    setLocationError("");
    if (!navigator.geolocation) {
      setLocationError(
        "Location is unavailable in this browser. Choose a city or event instead.",
      );
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setPosition({
          latitude: Number(coords.latitude.toFixed(4)),
          longitude: Number(coords.longitude.toFixed(4)),
        });
        setEventId("");
        setCityInput("");
        setLocating(false);
      },
      () => {
        setLocating(false);
        setLocationError(
          "Your location could not be accessed. Choose a city or event, or check browser permissions.",
        );
      },
      { timeout: 8000, maximumAge: 60_000 },
    );
  }
  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const customCity = cityInput.trim();
    const keyword = String(fields.get("keyword") ?? "").trim();
    setSearchResult(undefined);
    void run(async () => {
      const result = await mediaRequest<{ data: { results: PlaceResult[] } }>(
        "/api/v1/vendors/discovery/search",
        "POST",
        {
          category,
          keyword: keyword || undefined,
          ...(eventId
            ? { eventId }
            : position
              ? { location: position }
              : customCity
                ? { location: { city: customCity } }
                : {}),
          radiusMeters: Number(fields.get("radius")),
        },
      );
      setSearchResult({ category, matches: result.data.results });
    });
  }
  function shortlist(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected) return;
    const form = new FormData(event.currentTarget);
    void run(async () => {
      await mediaRequest("/api/v1/vendors", "POST", {
        businessName: form.get("name"),
        category: form.get("category"),
        googlePlaceId: selected.placeId,
      });
      setSelected(undefined);
      notify("Vendor added to My vendors.");
    });
  }
  return (
    <div className="workspace-page workspace-focused">
      <WorkspacePageHeader
        title="Discover vendors"
        description="Search Google Maps for businesses near your wedding or ceremony."
        actions={
          <Link className={secondary} href="/vendors">
            My vendors
          </Link>
        }
      />
      {!configured && (
        <p role="status" className="workspace-card text-sm">
          Vendor discovery is unavailable. You can still add businesses in My
          vendors.
        </p>
      )}
      {!selected && error && (
        <p role="alert" className="workspace-card text-sm text-destructive">
          {error}
        </p>
      )}
      <form className="workspace-toolbar" onSubmit={search}>
        <fieldset
          disabled={!configured || busy || locating}
          className="grid grid-cols-1 items-end gap-4 sm:grid-cols-2 xl:grid-cols-4"
        >
          <label className="block text-sm font-medium">
            Category
            <select
              className={field}
              value={category}
              onChange={(event) => setCategory(event.target.value)}
            >
              {categories.map((value) => (
                <option key={value}>{value}</option>
              ))}
            </select>
          </label>
          <label className="block text-sm font-medium">
            Keyword
            <input name="keyword" maxLength={100} className={field} />
          </label>
          <label className="block text-sm font-medium">
            Search near
            <select
              className={field}
              value={eventId}
              onChange={(event) => {
                setEventId(event.target.value);
                setPosition(undefined);
                setLocationError("");
              }}
            >
              <option value="">Wedding location or city</option>
              {events.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm font-medium">
            City
            <input
              name="city"
              maxLength={100}
              disabled={!!eventId}
              value={cityInput}
              onChange={(event) => {
                setCityInput(event.target.value);
                setPosition(undefined);
                setLocationError("");
              }}
              placeholder={city || "Enter a city"}
              className={field}
            />
          </label>
          <label className="block text-sm font-medium">
            Radius when coordinates are available
            <select name="radius" defaultValue="10000" className={field}>
              <option value="5000">5 km</option>
              <option value="10000">10 km</option>
              <option value="25000">25 km</option>
              <option value="50000">50 km</option>
            </select>
          </label>
          <div className="flex flex-wrap gap-2 sm:col-span-2">
            <button className={primary}>
              <Search size={18} aria-hidden="true" />
              Search vendors
            </button>
            <button
              type="button"
              className={secondary}
              onClick={useCurrentLocation}
            >
              {locating ? "Getting location…" : "Use my location"}
            </button>
            {position && (
              <button
                type="button"
                className={secondary}
                onClick={() => setPosition(undefined)}
              >
                Clear current location
              </button>
            )}
          </div>
        </fieldset>
        {position && (
          <p role="status" className="mt-3 text-sm">
            Search will use your approximate current location.
          </p>
        )}
        {locationError && (
          <p role="alert" className="mt-3 text-sm text-destructive">
            {locationError}
          </p>
        )}
        <p className="mt-3 text-sm text-muted-foreground">
          Some searches, including Photography, may return vendors outside the
          selected radius.
        </p>
      </form>
      {busy && !selected && <p role="status">Searching for vendors…</p>}
      {matches && (
        <section className="space-y-3">
          <h2 className="section-title">Results</h2>
          {!!matches.length && (
            <Image
              src="/google-maps-attribution.svg"
              alt="Google Maps"
              width={98}
              height={18}
              className="m-2.5"
              unoptimized
            />
          )}
          {!matches.length && (
            <p className="workspace-card" role="status">
              No vendors matched this search.
            </p>
          )}
          <div className="record-grid">
            {matches.map((row) => (
              <article key={row.placeId} className="workspace-card space-y-3">
                <h3 className="card-title">{row.name}</h3>
                {row.address && (
                  <p className="text-sm text-muted-foreground">{row.address}</p>
                )}
                {row.rating !== undefined && (
                  <p className="text-sm">
                    {row.rating} / 5
                    {row.reviewCount !== undefined &&
                      ` · ${row.reviewCount} reviews`}
                  </p>
                )}
                {row.attributions?.length ? (
                  <ul
                    className="flex flex-wrap gap-x-3 gap-y-1 text-sm text-muted-foreground"
                    aria-label="Data attribution"
                  >
                    {[...new Set(row.attributions)].flatMap((provider) => {
                      const urls = new Set(
                        row.attributionLinks
                          ?.filter((link) => link.provider === provider)
                          .map((link) => link.url),
                      );
                      if (!urls.size) return <li key={provider}>{provider}</li>;
                      return [...urls].map((url) => (
                        <li key={JSON.stringify([provider, url])}>
                          <a
                            href={url}
                            className="underline"
                            target="_blank"
                            rel="noreferrer"
                          >
                            {provider}
                          </a>
                        </li>
                      ));
                    })}
                  </ul>
                ) : null}
                <div className="flex flex-wrap gap-2">
                  {row.phone && (
                    <a
                      className={secondary}
                      href={`tel:${row.phone.replace(/[^+\d]/g, "")}`}
                    >
                      Call
                    </a>
                  )}
                  {row.websiteUrl && (
                    <a
                      className={secondary}
                      href={row.websiteUrl}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Website
                    </a>
                  )}
                  {row.mapsUrl && (
                    <a
                      className={secondary}
                      href={row.mapsUrl}
                      target="_blank"
                      rel="noreferrer"
                    >
                      <MapPin size={16} aria-hidden="true" />
                      View on Google Maps
                    </a>
                  )}
                  <button
                    type="button"
                    className={primary}
                    disabled={busy}
                    onClick={() => {
                      setSelected(row);
                      setError("");
                    }}
                  >
                    Add to My vendors
                  </button>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}
      {selected && (
        <GuestDialog
          title="Add to My vendors"
          pending={busy}
          close={() => setSelected(undefined)}
        >
          <form className="space-y-4" onSubmit={shortlist}>
            <p className="text-sm text-muted-foreground">
              Enter your vendor details. The Google Place ID is saved for
              reference.
            </p>
            <label className="block text-sm font-medium">
              Business name
              <input name="name" required maxLength={160} className={field} />
            </label>
            <label className="block text-sm font-medium">
              Category
              <select
                name="category"
                defaultValue={searchResult?.category}
                className={field}
              >
                {categories.map((value) => (
                  <option key={value}>{value}</option>
                ))}
              </select>
            </label>
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
            <button className={primary} disabled={busy}>
              Save vendor
            </button>
          </form>
        </GuestDialog>
      )}
    </div>
  );
}
