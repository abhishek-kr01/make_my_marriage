"use client";

import { notify } from "@/components/notifications";
/* eslint-disable @next/next/no-img-element -- Keep signed private images off the image optimization proxy. */

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Heart, ImageIcon } from "lucide-react";
import { BrandMark } from "@/components/brand-mark";
import { GuestDialog } from "@/features/guests/guest-dialog";
import { primary, secondary } from "@/features/organizers/organizer-client";
import type {
  CursorPage,
  PublicAlbum,
  PublicGallery,
  PublicPhoto,
} from "@/shared/contracts/media";
import { downloadImage, mediaRequest } from "./media-client";
import { MediaUpload } from "./media-upload";

const field =
  "field-control mt-1.5 block w-full rounded-md border bg-card px-3 py-2";

function GalleryImage({
  src,
  refresh,
  alt,
  className,
  lazy = false,
}: {
  src: string;
  refresh: string;
  alt: string;
  className: string;
  lazy?: boolean;
}) {
  const [attempt, setAttempt] = useState(0);
  if (attempt >= 2)
    return (
      <span
        className={`grid min-h-16 place-items-center bg-secondary text-sm text-muted-foreground ${className}`}
      >
        Photo unavailable
      </span>
    );
  return (
    <img
      src={attempt ? refresh : src}
      alt={alt}
      loading={lazy ? "lazy" : undefined}
      className={className}
      onError={() => setAttempt(attempt + 1)}
    />
  );
}

export function GuestGallery({ token }: { token: string }) {
  const root = `/api/v1/public/galleries/${token}`;
  const [gallery, setGallery] = useState<PublicGallery>();
  const [album, setAlbum] = useState<PublicAlbum>();
  const activeAlbum = useRef<string>(undefined);
  const photoRequest = useRef(0);
  const [photos, setPhotos] = useState<PublicPhoto[]>([]);
  const [next, setNext] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [photo, setPhoto] = useState<PublicPhoto>();
  const [report, setReport] = useState(false);

  useEffect(() => {
    let active = true;
    void mediaRequest<{ data: PublicGallery }>(root, "GET", undefined, true)
      .then(
        ({ data }) => {
          if (active) setGallery(data);
        },
        () => {
          if (active)
            setError(
              "This shared gallery is unavailable. Ask your organizer for the latest link.",
            );
        },
      )
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [root]);

  async function act(operation: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError("");

    try {
      await operation();
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : "Unable to complete this request.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function openAlbum(row: PublicAlbum, cursor?: string, refresh = false) {
    if (refresh && activeAlbum.current !== row.id) return;
    activeAlbum.current = row.id;
    const request = ++photoRequest.current;
    const page = await mediaRequest<CursorPage<PublicPhoto>>(
      `${root}/albums/${row.id}/photos${cursor ? "?" + new URLSearchParams({ cursor }) : ""}`,
      "GET",
      undefined,
      true,
    );
    if (activeAlbum.current !== row.id || photoRequest.current !== request)
      return;
    setAlbum(row);
    setPhotos((current) => (cursor ? [...current, ...page.data] : page.data));
    setNext(page.meta.nextCursor);
  }
  function sendReport(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!photo) return;
    const fields = new FormData(event.currentTarget);
    void act(async () => {
      await mediaRequest(
        `${root}/photos/${photo.id}/report`,
        "POST",
        {
          category: fields.get("category"),
          description: fields.get("description"),
          contactEmail:
            String(fields.get("contactEmail") ?? "").trim() || undefined,
        },
        true,
      );
      setReport(false);
      setPhoto(undefined);
      notify("Photo report sent.");
    });
  }
  return (
    <div className="min-h-dvh">
      <header className="border-b bg-card">
        <div className="invitation-container flex min-h-16 items-center gap-2 font-semibold">
          <BrandMark className="size-8 shrink-0 text-primary" /> Make My
          Marriage
        </div>
      </header>
      <main className="invitation-container space-y-6 py-6 sm:py-10">
        {loading && <p role="status">Loading wedding gallery…</p>}
        {!photo && error && (
          <div className="workspace-card space-y-2">
            {!gallery && <h1 className="public-title">Gallery unavailable</h1>}
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          </div>
        )}
        {gallery && (
          <>
            <header className="editorial-surface space-y-2 rounded-t-[3rem] rounded-b-xl border p-6 text-center sm:rounded-t-[5rem] sm:p-9">
              <Heart
                aria-hidden="true"
                size={24}
                className="mx-auto text-primary"
              />
              <h1 className="public-title">{gallery.weddingTitle}</h1>
              <p className="text-muted-foreground">Shared wedding memories</p>
            </header>
            {!album ? (
              <section className="space-y-4">
                <h2 className="section-title">Photo albums</h2>
                {!gallery.albums.length && (
                  <p className="workspace-card text-muted-foreground">
                    There are no shared albums yet.
                  </p>
                )}
                <ul className="record-grid">
                  {gallery.albums.map((row) => (
                    <li className="workspace-card space-y-3" key={row.id}>
                      {row.coverUrl ? (
                        <GalleryImage
                          key={row.coverUrl}
                          src={row.coverUrl}
                          refresh={`${root}/albums/${row.id}/cover`}
                          alt=""
                          lazy
                          className="aspect-[16/9] w-full rounded-lg object-cover"
                        />
                      ) : (
                        <div
                          aria-hidden="true"
                          className="grid aspect-[16/9] place-items-center rounded-lg bg-secondary text-primary"
                        >
                          <ImageIcon size={28} />
                        </div>
                      )}
                      <h3 className="card-title">{row.name}</h3>
                      {row.description && (
                        <p className="whitespace-pre-wrap text-sm wrap-anywhere">
                          {row.description}
                        </p>
                      )}
                      <p className="text-sm text-muted-foreground">
                        {row.photoCount} photos
                      </p>
                      <button
                        type="button"
                        className={secondary}
                        disabled={busy}
                        onClick={() => void act(() => openAlbum(row))}
                      >
                        View album
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            ) : (
              <>
                <section className="space-y-3">
                  <button
                    type="button"
                    className={secondary}
                    onClick={() => {
                      activeAlbum.current = undefined;
                      photoRequest.current++;
                      setAlbum(undefined);
                      setPhotos([]);
                      setNext(null);
                      setError("");
                    }}
                  >
                    All albums
                  </button>
                  <h2 className="section-title">{album.name}</h2>
                  {album.description && (
                    <p className="reading-measure whitespace-pre-wrap wrap-anywhere">
                      {album.description}
                    </p>
                  )}
                </section>
                {album.canUpload && (
                  <MediaUpload
                    key={album.id}
                    target={{
                      purpose: "GALLERY_PHOTO",
                      albumId: album.id,
                      guestToken: token,
                    }}
                    onUploaded={() => {
                      void openAlbum(album, undefined, true).catch(
                        (failure: unknown) => {
                          if (activeAlbum.current === album.id)
                            setError(
                              failure instanceof Error
                                ? failure.message
                                : "Unable to refresh photos.",
                            );
                        },
                      );
                    }}
                  />
                )}
                <section aria-label="Album photos" className="space-y-4">
                  {!photos.length && (
                    <p className="workspace-card text-sm text-muted-foreground">
                      No photos have been added to this album yet.
                    </p>
                  )}
                  <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {photos.map((row, index) => (
                      <li key={row.id}>
                        <button
                          type="button"
                          className="block w-full rounded-lg border bg-card p-1"
                          onClick={() => {
                            setPhoto(row);
                            setError("");
                          }}
                        >
                          <GalleryImage
                            key={row.thumbnailUrl}
                            src={row.thumbnailUrl}
                            refresh={`${root}/photos/${row.id}/thumbnail`}
                            alt={`Open wedding photo ${index + 1}`}
                            lazy
                            className="aspect-[4/3] w-full rounded-md bg-secondary object-cover"
                          />
                        </button>
                      </li>
                    ))}
                  </ul>
                  {next && (
                    <button
                      className={secondary}
                      type="button"
                      disabled={busy}
                      onClick={() => void act(() => openAlbum(album, next))}
                    >
                      Load more photos
                    </button>
                  )}
                </section>
              </>
            )}
          </>
        )}
      </main>
      {photo && (
        <GuestDialog
          title={report ? "Report photo" : "Wedding photo"}
          pending={busy}
          close={() => {
            setPhoto(undefined);
            setReport(false);
            setError("");
          }}
          wide={!report}
        >
          {error && (
            <p className="mb-3 text-sm text-destructive" role="alert">
              {error}
            </p>
          )}
          {report ? (
            <form className="space-y-4" onSubmit={sendReport}>
              <label className="block text-sm font-medium">
                Reason
                <select name="category" className={field}>
                  <option value="UNWANTED_PHOTO">Unwanted photo</option>
                  <option value="SPAM">Spam</option>
                  <option value="PRIVACY">Privacy</option>
                  <option value="OTHER">Other</option>
                </select>
              </label>
              <label className="block text-sm font-medium">
                What should we know?
                <textarea
                  name="description"
                  required
                  maxLength={2000}
                  rows={4}
                  className={field}
                />
              </label>
              <label className="block text-sm font-medium">
                Contact email (optional)
                <input
                  name="contactEmail"
                  type="email"
                  maxLength={254}
                  className={field}
                />
              </label>
              <button className={primary} disabled={busy}>
                Send report
              </button>
            </form>
          ) : (
            <div className="space-y-4">
              <GalleryImage
                key={photo.thumbnailUrl}
                src={photo.thumbnailUrl}
                refresh={`${root}/photos/${photo.id}/thumbnail`}
                alt="Wedding photo"
                className="mx-auto max-h-[60dvh] w-full rounded-lg object-contain"
              />
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className={primary}
                  disabled={busy}
                  onClick={() => void act(() => downloadImage(photo.id, token))}
                >
                  Download photo
                </button>
                <button
                  type="button"
                  className={secondary}
                  disabled={busy}
                  onClick={() => setReport(true)}
                >
                  Report photo
                </button>
              </div>
            </div>
          )}
        </GuestDialog>
      )}
    </div>
  );
}
