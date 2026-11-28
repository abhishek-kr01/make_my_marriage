"use client";

import { useState, type FormEvent } from "react";
import { Eye, Globe2, Monitor, Smartphone } from "lucide-react";
import { accountInputClass } from "@/features/auth/auth-fields";
import { GuestDialog } from "@/features/guests/guest-dialog";
import {
  OrganizerRequestError,
  organizerRequest,
  primary,
  secondary,
} from "@/features/organizers/organizer-client";
import {
  fontKeys,
  sectionKeys,
  websiteThemes,
  type PublicWebsite,
  type WebsiteDto,
  type WebsitePatch,
} from "@/shared/contracts/websites";
import type { WeddingDTO } from "@/shared/contracts/wedding";
import { ThemeThumbnail, WeddingWebsiteView } from "./wedding-website-view";

const endpoint = "/api/v1/websites/current";
const sectionLabels = {
  countdown: "Countdown",
  events: "Events",
  introduction: "Our story",
  rsvp: "RSVP",
  gallery: "Photo gallery",
  livestream: "Livestream",
  contact: "Contact details",
};
const fontLabels = {
  EDITORIAL: "Editorial serif",
  CLASSIC: "Classic serif",
  MODERN: "Modern sans-serif",
};
const siteStatus = {
  DRAFT: "Draft",
  PUBLISHED: "Published",
  UNPUBLISHED: "Unpublished",
};

export function WebsiteEditor({
  initial,
  preview,
  wedding,
  coverEnabled,
}: {
  initial: WebsiteDto | null;
  preview: PublicWebsite | null;
  wedding: WeddingDTO;
  coverEnabled: boolean;
}) {
  const [saved, setSaved] = useState(initial);
  const [draft, setDraft] = useState(initial);
  const [snapshot, setSnapshot] = useState(preview);
  const [theme, setTheme] = useState<WebsiteDto["theme"]>("ROYAL_TRADITIONAL");
  const [choosing, setChoosing] = useState(false);
  const [mobile, setMobile] = useState(false);
  const [dialog, setDialog] = useState<"preview" | "publish" | "unpublish">();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<{ message: string; code?: string }>();
  const [notice, setNotice] = useState("");
  const [coverFile, setCoverFile] = useState<File>();
  const dirty = JSON.stringify(saved) !== JSON.stringify(draft);

  async function apply(action: () => Promise<void>) {
    setPending(true);
    setError(undefined);
    setNotice("");
    try {
      await action();
    } catch (reason) {
      setError({
        message:
          reason instanceof Error
            ? reason.message
            : "The website could not be updated.",
        code: reason instanceof OrganizerRequestError ? reason.code : undefined,
      });
    } finally {
      setPending(false);
    }
  }
  async function sync(site: WebsiteDto) {
    setSaved(site);
    setDraft(site);
    setSnapshot(
      (await organizerRequest<{ data: PublicWebsite }>(endpoint + "/preview"))
        .data,
    );
  }
  function create() {
    return apply(async () => {
      const { data } = await organizerRequest<{ data: WebsiteDto }>(
        "/api/v1/websites",
        "POST",
        { theme },
      );
      await sync(data);
      setChoosing(false);
      setNotice("Website draft created.");
    });
  }
  function setCustom<K extends keyof WebsiteDto["customization"]>(
    key: K,
    value: WebsiteDto["customization"][K],
  ) {
    setDraft(
      (current) =>
        current && {
          ...current,
          customization: { ...current.customization, [key]: value },
        },
    );
  }
  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft || !saved || !dirty) return;
    const { customization } = draft;
    const patch: WebsitePatch = {
      expectedRevision: saved.revision,
      slug: draft.slug,
      visibility: draft.visibility,
      theme: draft.theme,
      customization: {
        primaryColor: customization.primaryColor?.trim() || null,
        fontKey: customization.fontKey ?? null,
        heroAssetId: customization.heroAssetId ?? null,
        welcomeMessage: customization.welcomeMessage?.trim() || null,
        coupleIntroduction: customization.coupleIntroduction?.trim() || null,
        sections: customization.sections,
        publicContact: customization.publicContact
          ? {
              name: customization.publicContact.name?.trim() || undefined,
              phone: customization.publicContact.phone?.trim() || undefined,
              email: customization.publicContact.email?.trim() || undefined,
            }
          : null,
      },
    };
    if (
      patch.customization?.publicContact &&
      !Object.values(patch.customization.publicContact).some(Boolean)
    )
      patch.customization.publicContact = null;
    return apply(async () => {
      const { data } = await organizerRequest<{ data: WebsiteDto }>(
        endpoint,
        "PATCH",
        patch,
      );
      await sync(data);
      setNotice("Website changes saved.");
    });
  }
  function uploadCover(file: File) {
    if (!saved) return;
    return apply(async () => {
      if (file.size > 3 * 1024 * 1024)
        throw new Error("Choose a cover image under 3 MB.");
      const response = await fetch(
        endpoint + "/cover?expectedRevision=" + saved.revision,
        {
          method: "POST",
          body: file,
          headers: { "Content-Type": file.type },
          signal: AbortSignal.timeout(25_000),
        },
      );
      const result = await response.json();
      if (!response.ok)
        throw new OrganizerRequestError(
          result.error?.code,
          result.error?.message ?? "The cover image could not be saved.",
        );
      await sync(result.data as WebsiteDto);
      setCoverFile(undefined);
      setNotice("Cover image saved.");
    });
  }
  function changePublication() {
    if (!saved || !dialog || dialog === "preview") return;
    const action = dialog;
    return apply(async () => {
      const { data } = await organizerRequest<{ data: WebsiteDto }>(
        endpoint + "/" + action,
        "POST",
        { expectedRevision: saved.revision },
      );
      setDialog(undefined);
      await sync(data);
      setNotice(
        action === "publish" ? "Website published." : "Website unpublished.",
      );
    });
  }
  const live = draft
    ? ({
        ...snapshot,
        slug: draft.slug,
        theme: draft.theme,
        weddingTitle: wedding.title,
        couple: wedding.couple,
        weddingDate: wedding.weddingDate,
        timezone: wedding.timezone ?? "Asia/Kolkata",
        primaryColor: /^#[0-9a-f]{6}$/i.test(
          draft.customization.primaryColor ?? "",
        )
          ? draft.customization.primaryColor
          : undefined,
        fontKey: draft.customization.fontKey,
        heroUrl: draft.customization.heroAssetId
          ? snapshot?.heroUrl
          : undefined,
        welcomeMessage: draft.customization.welcomeMessage,
        coupleIntroduction: draft.customization.coupleIntroduction,
        contact: draft.customization.sections.contact
          ? draft.customization.publicContact
          : undefined,
        sections: draft.customization.sections,
        events: snapshot?.events ?? [],
        livestreams: snapshot?.livestreams ?? [],
        rsvpAvailable: false,
        galleryAvailable:
          wedding.settings.galleryEnabled &&
          draft.customization.sections.gallery,
      } satisfies PublicWebsite)
    : null;

  const problem = error && (
    <div className="space-y-2 rounded-lg border border-destructive/35 bg-card p-4 text-sm">
      <p role="alert" className="text-destructive">
        {error.message}
      </p>
      {error.code === "REVISION_CONFLICT" && (
        <button
          type="button"
          className={secondary}
          disabled={pending}
          onClick={() =>
            void apply(async () => {
              const { data } = await organizerRequest<{
                data: WebsiteDto | null;
              }>(endpoint);
              if (!data) throw new Error("The website draft is unavailable.");
              setSaved(data);
              setDraft((current) =>
                current
                  ? {
                      ...current,
                      slug: data.publishedAt ? data.slug : current.slug,
                      publishedAt: data.publishedAt,
                      status: data.status,
                      revision: data.revision,
                    }
                  : data,
              );
              setNotice(
                "Latest revision loaded. Review your edits before saving again.",
              );
            })
          }
        >
          Load latest revision and keep edits
        </button>
      )}
    </div>
  );

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-editorial text-4xl">Wedding website</h1>
          <p className="mt-1 text-muted-foreground">
            Create and share your wedding website.
          </p>
        </div>
        {saved && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-primary-tint px-3 py-1 text-sm font-medium text-primary">
              {siteStatus[saved.status]}
            </span>
            <button className={secondary} onClick={() => setDialog("preview")}>
              <Eye size={17} aria-hidden="true" /> Preview
            </button>
            {saved.status === "PUBLISHED" ? (
              <button
                className={secondary}
                onClick={() => setDialog("unpublish")}
              >
                Unpublish
              </button>
            ) : (
              <button
                className={primary}
                disabled={dirty || pending}
                onClick={() => setDialog("publish")}
              >
                Review and publish
              </button>
            )}
          </div>
        )}
      </header>
      {notice && (
        <p role="status" className="rounded-lg border bg-card p-3 text-sm">
          {notice}
        </p>
      )}
      {!dialog && problem}
      {!saved && !choosing && (
        <section className="grid gap-5 rounded-2xl border bg-card p-6 md:grid-cols-2 md:p-9">
          <div className="space-y-4">
            <Globe2 className="text-primary" aria-hidden="true" />
            <h2 className="font-editorial text-3xl">
              A website as personal as your wedding.
            </h2>
            <p className="text-muted-foreground">
              Choose a theme, add your story, and decide what to share with
              guests.
            </p>
            <button className={primary} onClick={() => setChoosing(true)}>
              Choose a theme
            </button>
          </div>
          <div className="overflow-hidden rounded-xl border">
            <ThemeThumbnail theme="ROYAL_TRADITIONAL" />
          </div>
        </section>
      )}
      {!saved && choosing && (
        <section className="space-y-4">
          <h2 className="font-editorial text-3xl">Choose a website theme</h2>
          <div className="grid gap-4 lg:grid-cols-3">
            {websiteThemes.map((option) => (
              <article
                key={option.key}
                className="min-w-0 overflow-hidden rounded-xl border bg-card"
              >
                <ThemeThumbnail theme={option.key} />
                <div className="space-y-3 p-4">
                  <h3 className="font-editorial text-2xl">{option.name}</h3>
                  <p className="text-sm text-muted-foreground">
                    {option.description}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      className={theme === option.key ? primary : secondary}
                      aria-pressed={theme === option.key}
                      onClick={() => setTheme(option.key)}
                    >
                      {theme === option.key ? "Selected" : "Select theme"}
                    </button>
                    <a
                      href={option.previewUrl}
                      target="_blank"
                      rel="noreferrer"
                      className={secondary}
                    >
                      Preview theme
                    </a>
                  </div>
                </div>
              </article>
            ))}
          </div>
          <button
            type="button"
            className={primary}
            disabled={pending}
            onClick={() => void create()}
          >
            {pending ? "Creating…" : "Create website draft"}
          </button>
        </section>
      )}
      {saved && draft && live && (
        <>
          {saved.status === "PUBLISHED" && (
            <div className="flex flex-wrap items-center gap-2 rounded-xl border bg-card p-4 text-sm">
              {saved.visibility === "PUBLIC" ? (
                <>
                  <a
                    className="min-w-0 flex-1 break-all font-semibold text-primary underline"
                    href={"/w/" + saved.slug}
                    target="_blank"
                    rel="noreferrer"
                  >
                    /w/{saved.slug}
                  </a>
                  <button
                    className={secondary}
                    onClick={() =>
                      void apply(async () => {
                        await navigator.clipboard.writeText(
                          new URL("/w/" + saved.slug, window.location.origin)
                            .href,
                        );
                        setNotice("Public link copied.");
                      })
                    }
                  >
                    Copy public link
                  </button>
                </>
              ) : (
                <p>
                  Invitation-only. Guests open the website from their personal
                  invitation.
                </p>
              )}
            </div>
          )}
          <div className="grid items-start gap-5 xl:grid-cols-[minmax(20rem,25rem)_minmax(0,1fr)]">
            <form className="min-w-0 space-y-4" onSubmit={save}>
              <fieldset disabled={pending} className="min-w-0 space-y-4">
                <section className="space-y-3 rounded-xl border bg-card p-4">
                  <h2 className="font-editorial text-2xl">
                    Website appearance
                  </h2>
                  <div className="space-y-2">
                    <label className="block text-sm font-semibold">
                      Cover photograph
                      <input
                        type="file"
                        className={accountInputClass}
                        accept="image/jpeg,image/png,image/webp"
                        disabled={!coverEnabled || dirty}
                        onChange={(event) => {
                          const file = event.target.files?.[0];
                          event.target.value = "";
                          if (file) setCoverFile(file);
                        }}
                      />
                    </label>
                    <p className="text-sm text-muted-foreground">
                      {!coverEnabled
                        ? "Cover upload becomes available when private storage is configured."
                        : dirty
                          ? "Save your edits before uploading a cover."
                          : "JPEG, PNG or WebP · Up to 3 MB"}
                    </p>
                    {coverFile && (
                      <div className="space-y-2">
                        <p className="break-all text-sm">{coverFile.name}</p>
                        {saved.status === "PUBLISHED" && (
                          <p className="text-sm text-muted-foreground">
                            Saving the cover updates the published website.
                          </p>
                        )}
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            className={primary}
                            disabled={dirty || pending}
                            onClick={() => void uploadCover(coverFile)}
                          >
                            Save cover
                          </button>
                          <button
                            type="button"
                            className={secondary}
                            onClick={() => setCoverFile(undefined)}
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    )}
                    {draft.customization.heroAssetId && (
                      <button
                        className={secondary}
                        type="button"
                        onClick={() => setCustom("heroAssetId", undefined)}
                      >
                        Remove cover
                      </button>
                    )}
                  </div>
                  <label className="block text-sm font-semibold">
                    Theme
                    <select
                      className={accountInputClass}
                      value={draft.theme}
                      onChange={(event) =>
                        setDraft({
                          ...draft,
                          theme: event.target.value as WebsiteDto["theme"],
                        })
                      }
                    >
                      {websiteThemes.map((option) => (
                        <option key={option.key} value={option.key}>
                          {option.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block text-sm font-semibold">
                    Primary color
                    <input
                      className={accountInputClass}
                      maxLength={7}
                      placeholder="#722F43"
                      pattern="#[0-9A-Fa-f]{6}"
                      value={draft.customization.primaryColor ?? ""}
                      onChange={(event) =>
                        setCustom("primaryColor", event.target.value)
                      }
                    />
                  </label>
                  <label className="block text-sm font-semibold">
                    Typography
                    <select
                      className={accountInputClass}
                      value={draft.customization.fontKey ?? ""}
                      onChange={(event) =>
                        setCustom(
                          "fontKey",
                          (event.target.value ||
                            undefined) as WebsiteDto["customization"]["fontKey"],
                        )
                      }
                    >
                      <option value="">Theme default</option>
                      {fontKeys.map((font) => (
                        <option key={font} value={font}>
                          {fontLabels[font]}
                        </option>
                      ))}
                    </select>
                  </label>
                </section>
                <section className="space-y-3 rounded-xl border bg-card p-4">
                  <h2 className="font-editorial text-2xl">
                    Website information
                  </h2>
                  <label className="block text-sm font-semibold">
                    Website address
                    <input
                      className={accountInputClass}
                      value={draft.slug}
                      maxLength={100}
                      pattern="[a-z0-9]+(-[a-z0-9]+)*"
                      disabled={Boolean(saved.publishedAt)}
                      required
                      minLength={3}
                      onChange={(event) =>
                        setDraft({ ...draft, slug: event.target.value })
                      }
                    />
                  </label>
                  <p className="break-all text-sm text-muted-foreground">
                    /w/{draft.slug}
                    {saved.publishedAt &&
                      " · Permanent after first publication"}
                  </p>
                  <label className="block text-sm font-semibold">
                    Welcome message
                    <textarea
                      className={accountInputClass}
                      rows={3}
                      maxLength={4000}
                      value={draft.customization.welcomeMessage ?? ""}
                      onChange={(event) =>
                        setCustom("welcomeMessage", event.target.value)
                      }
                    />
                  </label>
                  <label className="block text-sm font-semibold">
                    Couple introduction
                    <textarea
                      className={accountInputClass}
                      rows={3}
                      maxLength={4000}
                      value={draft.customization.coupleIntroduction ?? ""}
                      onChange={(event) =>
                        setCustom("coupleIntroduction", event.target.value)
                      }
                    />
                  </label>
                </section>
                <section className="space-y-3 rounded-xl border bg-card p-4">
                  <h2 className="font-editorial text-2xl">
                    Sections &amp; visibility
                  </h2>
                  <div className="grid grid-cols-2 gap-x-2">
                    {sectionKeys.map((key) => (
                      <label
                        key={key}
                        className="flex min-h-11 items-center gap-2 text-sm"
                      >
                        <input
                          type="checkbox"
                          checked={draft.customization.sections[key]}
                          onChange={(event) =>
                            setCustom("sections", {
                              ...draft.customization.sections,
                              [key]: event.target.checked,
                            })
                          }
                        />{" "}
                        {sectionLabels[key]}
                      </label>
                    ))}
                  </div>
                  <label className="block text-sm font-semibold">
                    Who can view the website
                    <select
                      className={accountInputClass}
                      value={draft.visibility}
                      onChange={(event) =>
                        setDraft({
                          ...draft,
                          visibility: event.target
                            .value as WebsiteDto["visibility"],
                        })
                      }
                    >
                      <option value="INVITATION_ONLY">Invitation-only</option>
                      <option value="PUBLIC">Public</option>
                    </select>
                  </label>
                  {draft.customization.sections.contact && (
                    <div className="space-y-2">
                      <p className="text-sm text-muted-foreground">
                        Only enter details you want website visitors to see.
                      </p>
                      {(["name", "phone", "email"] as const).map((field) => (
                        <label
                          key={field}
                          className="block text-sm font-semibold capitalize"
                        >
                          {field}
                          <input
                            className={accountInputClass}
                            type={
                              field === "phone"
                                ? "tel"
                                : field === "email"
                                  ? "email"
                                  : "text"
                            }
                            maxLength={
                              field === "name"
                                ? 100
                                : field === "phone"
                                  ? 32
                                  : 254
                            }
                            value={
                              draft.customization.publicContact?.[field] ?? ""
                            }
                            onChange={(event) =>
                              setCustom("publicContact", {
                                ...draft.customization.publicContact,
                                [field]: event.target.value,
                              })
                            }
                          />
                        </label>
                      ))}
                    </div>
                  )}
                </section>
              </fieldset>
              <div className="flex flex-wrap items-center gap-3">
                <button
                  className={primary}
                  type="submit"
                  disabled={!dirty || pending}
                >
                  {pending ? "Saving…" : "Save changes"}
                </button>
                {dirty && (
                  <span className="text-sm text-muted-foreground">
                    {saved.status === "PUBLISHED"
                      ? "Saving updates the published website."
                      : "Unsaved changes"}
                  </span>
                )}
              </div>
            </form>
            <section className="min-w-0 overflow-hidden rounded-xl border bg-card">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2">
                <h2 className="font-semibold">Website preview</h2>
                <div className="flex gap-1">
                  <button
                    className={secondary}
                    type="button"
                    aria-pressed={!mobile}
                    onClick={() => setMobile(false)}
                  >
                    <Monitor size={16} aria-hidden="true" /> Desktop
                  </button>
                  <button
                    className={secondary}
                    type="button"
                    aria-pressed={mobile}
                    onClick={() => setMobile(true)}
                  >
                    <Smartphone size={16} aria-hidden="true" /> Mobile
                  </button>
                </div>
              </div>
              <div className={mobile ? "mx-auto max-w-[390px] border-x" : ""}>
                <WeddingWebsiteView site={live} />
              </div>
            </section>
          </div>
        </>
      )}
      {dialog && saved && (
        <GuestDialog
          title={
            dialog === "preview"
              ? "Website preview"
              : dialog === "publish"
                ? "Review & publish"
                : "Unpublish website"
          }
          pending={pending}
          close={() => {
            setDialog(undefined);
            setError(undefined);
          }}
        >
          {dialog === "preview" && live ? (
            <WeddingWebsiteView site={live} />
          ) : (
            <div className="space-y-4">
              <dl className="space-y-2 text-sm">
                <div>
                  <dt className="font-semibold">Website address</dt>
                  <dd className="break-all">/w/{saved.slug}</dd>
                </div>
                <div>
                  <dt className="font-semibold">Visibility</dt>
                  <dd>
                    {saved.visibility === "PUBLIC"
                      ? "Public"
                      : "Invitation-only"}
                  </dd>
                </div>
                {dialog === "publish" &&
                  saved.customization.sections.events && (
                    <div>
                      <dt className="font-semibold">Schedule preview</dt>
                      <dd>
                        {snapshot?.events.length ?? 0}
                        {saved.visibility === "INVITATION_ONLY"
                          ? " eligible events · the schedule depends on each guest’s invitation"
                          : " public events"}
                      </dd>
                    </div>
                  )}
                {dialog === "publish" && snapshot?.contact && (
                  <div>
                    <dt className="font-semibold">Contact details shared</dt>
                    <dd className="break-words">
                      {Object.values(snapshot.contact).join(" · ")}
                    </dd>
                  </div>
                )}
              </dl>
              <p>
                {dialog === "unpublish"
                  ? "Guests will lose access to the website. Your configuration and address will be kept."
                  : saved.visibility === "PUBLIC"
                    ? "Anyone with the address can view your published information. The address becomes permanent after publication."
                    : "Only guests with a current invitation can view the website. The address becomes permanent after publication."}
              </p>
              <button
                className={primary}
                disabled={pending}
                onClick={() => void changePublication()}
              >
                {pending
                  ? "Updating…"
                  : dialog === "publish"
                    ? "Publish website"
                    : "Confirm unpublish"}
              </button>
            </div>
          )}
          {problem}
        </GuestDialog>
      )}
    </div>
  );
}
