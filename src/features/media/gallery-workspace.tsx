"use client";
/* eslint-disable @next/next/no-img-element -- Signed private images must be fetched directly from storage. */

import { useRef, useState, type FormEvent } from "react";
import { Camera, FolderPlus, ImageIcon } from "lucide-react";
import { GuestDialog } from "@/features/guests/guest-dialog";
import { primary, secondary } from "@/features/organizers/organizer-client";
import { WorkspacePageHeader } from "@/features/weddings/workspace-page-header";
import type {
  AlbumDTO,
  CursorPage,
  GallerySettings,
  MediaDTO,
  MediaStatus,
  UsageDTO,
} from "@/shared/contracts/media";
import { downloadImage, mediaRequest } from "./media-client";
import { MediaUpload } from "./media-upload";

const api = "/api/v1";
const inputClass =
  "field-control mt-1.5 block w-full rounded-md border bg-card px-3 py-2";
type Edit =
  | { type: "album"; row?: AlbumDTO }
  | { type: "remove-album"; row: AlbumDTO }
  | { type: "remove-photo"; row: MediaDTO }
  | { type: "rotate-link" | "revoke-link" }
  | { type: "photo"; row: MediaDTO };
type Share = { url: string; generation: number; qr: string };

export function GalleryWorkspace({
  initialAlbums,
  initialSettings,
  initialUsage,
  events,
  storageEnabled,
}: {
  initialAlbums: AlbumDTO[];
  initialSettings: GallerySettings;
  initialUsage: UsageDTO;
  events: { id: string; name: string }[];
  storageEnabled: boolean;
}) {
  const [albums, setAlbums] = useState(initialAlbums);
  const [settings, setSettings] = useState(initialSettings);
  const [usage, setUsage] = useState(initialUsage);
  const [albumId, setAlbumId] = useState<string>();
  const [status, setStatus] = useState<MediaStatus>("AVAILABLE");
  const activeAlbum = useRef<string>(undefined);
  const photoRequest = useRef(0);
  const photoStatus = useRef<MediaStatus>("AVAILABLE");
  const [photos, setPhotos] = useState<MediaDTO[]>([]);
  const [next, setNext] = useState<string | null>(null);
  const [edit, setEdit] = useState<Edit>();
  const [share, setShare] = useState<Share>();
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const album = albums.find((row) => row.id === albumId);
  const live = albums.filter((row) => row.lifecycle === "ACTIVE");
  const storage = usage.usage.storedMediaBytes + usage.usage.reservedMediaBytes;
  const storageLimit = usage.limits.storageBytes;

  function failed(failure: unknown) {
    setError(
      failure instanceof Error
        ? failure.message
        : "The request could not be completed.",
    );
  }
  async function act(run: () => Promise<void>) {
    if (pending) return;
    setError("");
    setNotice("");
    setPending(true);
    try {
      await run();
    } catch (failure) {
      failed(failure);
    } finally {
      setPending(false);
    }
  }
  async function loadAlbums() {
    const [rows, totals] = await Promise.all([
      mediaRequest<{ data: AlbumDTO[] }>(api + "/albums?limit=50"),
      mediaRequest<{ data: UsageDTO }>(api + "/weddings/current/usage"),
    ]);
    setAlbums(rows.data);
    setUsage(totals.data);
  }
  async function loadPhotos(
    id: string,
    nextStatus = photoStatus.current,
    page?: string,
  ) {
    if (id !== activeAlbum.current) return;
    const request = ++photoRequest.current;
    const query = new URLSearchParams({ status: nextStatus });
    if (page) query.set("cursor", page);
    const result = await mediaRequest<CursorPage<MediaDTO>>(
      `${api}/albums/${id}/photos?${query}`,
    );
    if (id !== activeAlbum.current || request !== photoRequest.current) return;
    setPhotos((previous) =>
      page ? [...previous, ...result.data] : result.data,
    );
    setNext(result.meta.nextCursor);
    photoStatus.current = nextStatus;
    setStatus(nextStatus);
  }
  function closeAlbum() {
    activeAlbum.current = undefined;
    photoRequest.current++;
    setAlbumId(undefined);
    setPhotos([]);
    setNext(null);
  }
  function selectAlbum(id: string) {
    void act(async () => {
      activeAlbum.current = id;
      await loadPhotos(id, "AVAILABLE");
      if (activeAlbum.current === id) setAlbumId(id);
    });
  }
  function submitAlbum(event: FormEvent<HTMLFormElement>, row?: AlbumDTO) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const description = String(fields.get("description") ?? "").trim();
    const eventId = String(fields.get("eventId") ?? "");
    void act(async () => {
      await mediaRequest(
        api + "/albums" + (row ? "/" + row.id : ""),
        row ? "PATCH" : "POST",
        {
          name: fields.get("name"),
          description: description || (row ? null : undefined),
          eventId: eventId || (row ? null : undefined),
          guestVisible: fields.has("guestVisible"),
          guestUploadsEnabled: fields.has("guestUploadsEnabled"),
          expectedRevision: row?.revision,
        },
      );
      setEdit(undefined);
      await loadAlbums();
      setNotice(row ? "Album updated." : "Album created.");
    });
  }
  function saveSharing(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    void act(async () => {
      const { data } = await mediaRequest<{ data: GallerySettings }>(
        api + "/gallery/settings",
        "PATCH",
        {
          galleryEnabled: fields.has("galleryEnabled"),
          guestUploadsEnabled: fields.has("guestUploadsEnabled"),
        },
      );
      setSettings(data);
      if (!data.galleryEnabled) setShare(undefined);
      setNotice("Gallery settings saved.");
    });
  }
  function changeLink(action: "create" | "rotate" | "revoke") {
    void act(async () => {
      if (action === "revoke") {
        await mediaRequest(api + "/gallery/link/revoke", "POST");
        setSettings({ ...settings, linkStatus: "REVOKED" });
        setShare(undefined);
        setEdit(undefined);
        setNotice("Gallery link revoked.");
        return;
      }
      const { data } = await mediaRequest<{ data: Omit<Share, "qr"> }>(
        api + "/gallery/link" + (action === "rotate" ? "/rotate" : ""),
        "POST",
      );
      const { toDataURL } = await import("qrcode");
      setShare({
        ...data,
        qr: await toDataURL(data.url, {
          errorCorrectionLevel: "M",
          width: 224,
          margin: 2,
        }),
      });
      setSettings({ ...settings, linkStatus: "ACTIVE" });
      setEdit(undefined);
    });
  }
  function remove(row: AlbumDTO | MediaDTO, kind: "album" | "photo") {
    void act(async () => {
      await mediaRequest(
        `${api}/${kind === "album" ? "albums" : "media"}/${row.id}?expectedRevision=${row.revision}`,
        "DELETE",
      );
      setEdit(undefined);
      if (kind === "album" && activeAlbum.current === row.id) closeAlbum();
      else if (album) await loadPhotos(album.id);
      await loadAlbums();
      setNotice(
        kind === "album"
          ? "Album removed. Storage cleanup is queued."
          : "Photo removed.",
      );
    });
  }
  return (
    <div className="workspace-page">
      <WorkspacePageHeader
        title="Photo gallery"
        description="Organize wedding photos and share selected albums privately."
        actions={
          <button
            type="button"
            className={primary}
            onClick={() => setEdit({ type: "album" })}
          >
            <FolderPlus size={18} aria-hidden="true" /> Create album
          </button>
        }
      />
      {notice && (
        <p role="status" className="rounded-lg border bg-card p-3 text-sm">
          {notice}
        </p>
      )}
      {!edit && error && (
        <p
          role="alert"
          className="rounded-lg border bg-card p-3 text-sm text-destructive"
        >
          {error}
        </p>
      )}
      {!storageEnabled && (
        <p role="status" className="rounded-lg border bg-card p-3 text-sm">
          Photo uploads are unavailable until private storage is configured.
        </p>
      )}
      <section className="workspace-card space-y-3">
        <h2 className="card-title">Gallery access and storage</h2>
        <p className="text-sm text-muted-foreground">
          {(storage / 1_000_000).toFixed(1)} MB used or reserved of{" "}
          {(storageLimit / 1_000_000).toLocaleString("en-IN")} MB ·{" "}
          {usage.usage.storedPhotoCount.toLocaleString("en-IN")} photos saved of{" "}
          {usage.limits.maxPhotos.toLocaleString("en-IN")}
        </p>
        <form
          className="flex flex-wrap items-center gap-x-5 gap-y-3"
          onSubmit={saveSharing}
        >
          <label className="flex min-h-11 items-center gap-2 text-sm">
            <input
              type="checkbox"
              name="galleryEnabled"
              defaultChecked={settings.galleryEnabled}
            />{" "}
            Enable guest gallery
          </label>
          <label className="flex min-h-11 items-center gap-2 text-sm">
            <input
              type="checkbox"
              name="guestUploadsEnabled"
              defaultChecked={settings.guestUploadsEnabled}
            />{" "}
            Allow guest uploads
          </label>
          <button disabled={pending} className={secondary}>
            Save gallery access
          </button>
        </form>
        {settings.galleryEnabled && (
          <div className="flex flex-wrap items-center gap-2 border-t pt-3">
            {settings.linkStatus !== "REVOKED" && (
              <button
                type="button"
                className={primary}
                disabled={pending}
                onClick={() => changeLink("create")}
              >
                {settings.linkStatus === "ACTIVE"
                  ? "Show link and QR"
                  : "Generate gallery link"}
              </button>
            )}
            {settings.linkStatus !== "NONE" && (
              <button
                type="button"
                className={secondary}
                disabled={pending}
                onClick={() => setEdit({ type: "rotate-link" })}
              >
                Rotate link
              </button>
            )}
            {settings.linkStatus === "ACTIVE" && (
              <button
                type="button"
                className={secondary}
                disabled={pending}
                onClick={() => setEdit({ type: "revoke-link" })}
              >
                Revoke link
              </button>
            )}
          </div>
        )}
        {share && (
          <div className="space-y-3 border-t pt-3">
            <p className="text-sm text-muted-foreground">
              Anyone with this link can see albums marked guest visible.
            </p>
            <img
              src={share.qr}
              width={224}
              height={224}
              alt="Shared wedding gallery QR code"
              className="max-w-full rounded-lg border"
            />
            <div className="flex flex-wrap gap-2">
              <a
                className={secondary}
                href={share.url}
                target="_blank"
                rel="noreferrer"
              >
                Open shared gallery
              </a>
              <button
                className={secondary}
                onClick={() =>
                  void act(async () => {
                    await navigator.clipboard.writeText(share.url);
                    setNotice("Gallery link copied.");
                  })
                }
              >
                Copy link
              </button>
              <a
                className={secondary}
                href={share.qr}
                download="wedding-gallery-qr.png"
              >
                Download QR
              </a>
            </div>
          </div>
        )}
      </section>
      {album ? (
        <>
          <section className="workspace-card space-y-3">
            <button type="button" className={secondary} onClick={closeAlbum}>
              All albums
            </button>
            <h2 className="section-title">{album.name}</h2>
            {album.description && (
              <p className="reading-measure whitespace-pre-wrap wrap-anywhere text-muted-foreground">
                {album.description}
              </p>
            )}
            <div className="flex flex-wrap items-center gap-2">
              <p className="mr-2 text-sm text-muted-foreground">
                {album.guestVisible ? "Guest visible" : "Organizers only"}
              </p>
              <button
                type="button"
                className={secondary}
                onClick={() => setEdit({ type: "album", row: album })}
              >
                Edit album
              </button>
              <button
                type="button"
                className={secondary}
                onClick={() => setEdit({ type: "remove-album", row: album })}
              >
                Delete album
              </button>
            </div>
          </section>
          {storageEnabled && (
            <MediaUpload
              key={album.id}
              target={{ purpose: "GALLERY_PHOTO", albumId: album.id }}
              onUploaded={() => {
                void Promise.all([loadPhotos(album.id), loadAlbums()]).catch(
                  failed,
                );
              }}
            />
          )}
          <section className="space-y-4">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <h2 className="card-title">Album photos</h2>
              <div className="flex flex-wrap items-center gap-2">
                <label className="text-sm font-medium">
                  Photo status{" "}
                  <select
                    className="field-control rounded-md border bg-card px-3"
                    value={status}
                    disabled={pending}
                    onChange={(event) => {
                      const value = event.target.value as MediaStatus;
                      void act(() => loadPhotos(album.id, value));
                    }}
                  >
                    <option value="AVAILABLE">Available</option>
                    <option value="PROCESSING">Processing</option>
                    <option value="UPLOADING">Uploading</option>
                    <option value="FAILED">Failed</option>
                  </select>
                </label>
                <button
                  type="button"
                  className={secondary}
                  disabled={pending}
                  onClick={() => void act(() => loadPhotos(album.id))}
                >
                  Refresh photos
                </button>
              </div>
            </div>
            {!photos.length && (
              <p className="workspace-card text-sm text-muted-foreground">
                No photos with this status.
              </p>
            )}
            <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {photos.map((photo) => (
                <li className="workspace-card space-y-3" key={photo.id}>
                  {photo.thumbnailUrl && (
                    <button
                      className="block w-full rounded-lg"
                      type="button"
                      onClick={() => setEdit({ type: "photo", row: photo })}
                    >
                      <img
                        src={photo.thumbnailUrl}
                        alt={photo.originalFilename ?? "Wedding photo"}
                        loading="lazy"
                        className="aspect-[4/3] w-full rounded-lg bg-secondary object-cover"
                      />
                    </button>
                  )}
                  <p className="text-sm font-medium wrap-anywhere">
                    {photo.originalFilename}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {photo.source === "GUEST"
                      ? "Guest upload"
                      : "Organizer upload"}{" "}
                    · {photo.status.toLowerCase()}
                  </p>
                  {photo.failureCode && (
                    <p className="text-xs text-destructive">
                      This image could not be published.
                    </p>
                  )}
                  <div className="flex flex-wrap gap-2">
                    {photo.status === "AVAILABLE" && (
                      <>
                        <button
                          className={secondary}
                          disabled={pending}
                          onClick={() =>
                            void act(() => downloadImage(photo.id))
                          }
                        >
                          Download
                        </button>
                        <button
                          className={secondary}
                          disabled={pending || album.coverAssetId === photo.id}
                          onClick={() =>
                            void act(async () => {
                              await mediaRequest(
                                api + "/albums/" + album.id,
                                "PATCH",
                                {
                                  expectedRevision: album.revision,
                                  coverAssetId: photo.id,
                                },
                              );
                              await loadAlbums();
                              setNotice("Album cover updated.");
                            })
                          }
                        >
                          {album.coverAssetId === photo.id
                            ? "Album cover"
                            : "Set as cover"}
                        </button>
                      </>
                    )}
                    <button
                      className={secondary}
                      onClick={() =>
                        setEdit({ type: "remove-photo", row: photo })
                      }
                    >
                      Delete photo
                    </button>
                  </div>
                </li>
              ))}
            </ul>
            {next && (
              <button
                type="button"
                className={secondary}
                disabled={pending}
                onClick={() =>
                  void act(() => loadPhotos(album.id, status, next))
                }
              >
                Load more photos
              </button>
            )}
          </section>
        </>
      ) : (
        <section className="space-y-4">
          <h2 className="section-title">Wedding memories</h2>
          {!live.length && (
            <div className="workspace-card space-y-2">
              <Camera size={24} className="text-primary" aria-hidden="true" />
              <h3 className="card-title">No albums yet</h3>
              <p className="text-sm text-muted-foreground">
                Create an album to start collecting wedding photos.
              </p>
            </div>
          )}
          <ul className="record-grid">
            {live.map((row) => (
              <li key={row.id} className="workspace-card space-y-3">
                {row.coverUrl ? (
                  <img
                    src={row.coverUrl}
                    alt=""
                    loading="lazy"
                    className="aspect-[16/9] w-full rounded-lg object-cover"
                  />
                ) : (
                  <div
                    aria-hidden="true"
                    className="grid aspect-[16/9] place-items-center rounded-lg bg-primary-tint text-primary"
                  >
                    <ImageIcon size={28} />
                  </div>
                )}
                <h3 className="card-title">{row.name}</h3>
                <p className="text-sm text-muted-foreground">
                  {row.photoCount} photos ·{" "}
                  {row.guestVisible ? "Guest visible" : "Organizers only"}
                </p>
                <button
                  type="button"
                  className={secondary}
                  disabled={pending}
                  onClick={() => selectAlbum(row.id)}
                >
                  Open album
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {edit && (
        <GuestDialog
          title={
            edit.type === "album"
              ? edit.row
                ? "Edit album"
                : "Create album"
              : edit.type === "remove-album"
                ? "Delete album?"
                : edit.type === "remove-photo"
                  ? "Delete photo?"
                  : edit.type === "rotate-link"
                    ? "Replace the gallery link?"
                    : edit.type === "revoke-link"
                      ? "Revoke the gallery link?"
                      : "Wedding photo"
          }
          pending={pending}
          close={() => {
            setEdit(undefined);
            setError("");
          }}
          wide={edit.type === "photo"}
        >
          {error && (
            <p role="alert" className="mb-3 text-sm text-destructive">
              {error}
            </p>
          )}
          {edit.type === "album" && (
            <form
              className="space-y-4"
              onSubmit={(event) => submitAlbum(event, edit.row)}
            >
              <label className="block text-sm font-medium">
                Album name
                <input
                  name="name"
                  className={inputClass}
                  required
                  maxLength={120}
                  defaultValue={edit.row?.name}
                />
              </label>
              <label className="block text-sm font-medium">
                Description
                <textarea
                  name="description"
                  className={inputClass}
                  rows={3}
                  maxLength={1000}
                  defaultValue={edit.row?.description}
                />
              </label>
              <label className="block text-sm font-medium">
                Wedding event
                <select
                  name="eventId"
                  className={inputClass}
                  defaultValue={edit.row?.eventId ?? ""}
                >
                  <option value="">No event</option>
                  {events.map((event) => (
                    <option key={event.id} value={event.id}>
                      {event.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex min-h-11 items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  name="guestVisible"
                  defaultChecked={edit.row?.guestVisible}
                />{" "}
                Let gallery guests see this album
              </label>
              <label className="flex min-h-11 items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  name="guestUploadsEnabled"
                  defaultChecked={edit.row?.guestUploadsEnabled}
                />{" "}
                Allow guest uploads to this album
              </label>
              <button className={primary} disabled={pending}>
                {edit.row ? "Save album" : "Create album"}
              </button>
            </form>
          )}
          {edit.type === "photo" && edit.row.thumbnailUrl && (
            <img
              src={edit.row.thumbnailUrl}
              className="mx-auto max-h-[65dvh] w-full rounded-lg object-contain"
              alt={edit.row.originalFilename ?? "Wedding photo"}
            />
          )}
          {edit.type === "remove-album" && (
            <div className="space-y-4">
              <p className="text-sm">
                This removes the album and its photos from the gallery.
              </p>
              <button
                className={primary}
                disabled={pending}
                onClick={() => remove(edit.row, "album")}
              >
                Delete album
              </button>
            </div>
          )}
          {edit.type === "remove-photo" && (
            <div className="space-y-4">
              <p className="text-sm">
                This removes the photo from the album and blocks new downloads.
              </p>
              <button
                className={primary}
                disabled={pending}
                onClick={() => remove(edit.row, "photo")}
              >
                Delete photo
              </button>
            </div>
          )}
          {(edit.type === "rotate-link" || edit.type === "revoke-link") && (
            <div className="space-y-4">
              <p className="text-sm">
                {edit.type === "rotate-link"
                  ? "The current link and QR code will stop working. Share the new link with your guests."
                  : "The current link and QR code will stop working. Guests will lose access to the gallery."}
              </p>
              <button
                className={primary}
                disabled={pending}
                onClick={() =>
                  changeLink(edit.type === "rotate-link" ? "rotate" : "revoke")
                }
              >
                {edit.type === "rotate-link" ? "Replace link" : "Revoke link"}
              </button>
            </div>
          )}
        </GuestDialog>
      )}
    </div>
  );
}
