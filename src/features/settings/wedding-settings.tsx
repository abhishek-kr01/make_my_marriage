"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { GuestDialog } from "@/features/guests/guest-dialog";
import { mediaRequest, uploadImage } from "@/features/media/media-client";
import { primary, secondary } from "@/features/organizers/organizer-client";
import { localInstant, zonedTime } from "@/features/planning/planning-display";
import { WorkspacePageHeader } from "@/features/weddings/workspace-page-header";
import { localCalendarDate } from "@/shared/contracts/wedding-date";
import type { WeddingDTO, WeddingPatch } from "@/shared/contracts/wedding";
import { DeleteConfirmation } from "./delete-confirmation";

const endpoint = "/api/v1/weddings/current";
const inputClass =
  "field-control mt-1 block w-full rounded-md border bg-card px-3 py-2";
const categoryRows = [
  ["customExpenseCategories", "Expense categories"],
  ["customVendorCategories", "Vendor categories"],
  ["customGuestCategories", "Guest categories"],
] as const;

export function WeddingSettings({
  wedding,
  admin,
  storageEnabled,
}: {
  wedding: WeddingDTO;
  admin: boolean;
  storageEnabled: boolean;
}) {
  const router = useRouter();
  const [saved, setSaved] = useState(wedding);
  const [pending, setPending] = useState("");
  const [feedback, setFeedback] = useState<{
    section: string;
    error?: string;
    notice?: string;
  }>();
  const [confirm, setConfirm] = useState<"completion" | "rsvp">();
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [guestChanges, setGuestChanges] = useState<{
    rsvpDeadlineAt?: string | null;
    defaultAdditionalGuests: number;
  }>();
  const timezones = Intl.supportedValuesOf("timeZone");
  const deadline = saved.settings.rsvpDeadlineAt;
  const deadlineLocal = deadline
    ? localCalendarDate(new Date(deadline), saved.timezone) +
      "T" +
      zonedTime(deadline, saved.timezone)
    : "";

  async function save(
    section: string,
    run: () => Promise<WeddingDTO>,
    notice: string,
  ) {
    if (pending) return;
    setFeedback(undefined);
    setPending(section);
    try {
      setSaved(await run());
      setFeedback({ section, notice });
      setConfirm(undefined);
      router.refresh();
    } catch (error) {
      setFeedback({
        section,
        error:
          error instanceof Error
            ? error.message
            : "The change could not be saved.",
      });
    } finally {
      setPending("");
    }
  }
  async function patch(path: string, body: unknown, method = "PATCH") {
    return (
      await mediaRequest<{ data: WeddingDTO }>(endpoint + path, method, body)
    ).data;
  }
  function feedbackFor(section: string) {
    if (feedback?.section !== section) return null;
    return feedback.error ? (
      <p role="alert" className="text-sm text-destructive">
        {feedback.error}
      </p>
    ) : (
      <p role="status" className="text-sm text-primary">
        {feedback.notice}
      </p>
    );
  }
  function saveDetails(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const text = (key: string) => String(fields.get(key) ?? "").trim();
    const input: WeddingPatch = {};
    const couple = {
      partnerOneName: text("partnerOneName"),
      partnerTwoName: text("partnerTwoName"),
    };
    if (text("title") !== saved.title) input.title = text("title");
    if (
      couple.partnerOneName !== saved.couple.partnerOneName ||
      couple.partnerTwoName !== saved.couple.partnerTwoName
    )
      input.couple = couple;
    if (text("date") !== (saved.weddingDate ?? ""))
      input.weddingDate = text("date") || null;
    if (text("timezone") !== saved.timezone) input.timezone = text("timezone");
    if (text("city") !== (saved.location?.city ?? ""))
      input.location = { city: text("city") || null };
    if (text("tradition") !== (saved.tradition ?? ""))
      input.tradition = text("tradition") || null;
    if (text("description") !== (saved.description ?? ""))
      input.description = text("description") || null;
    if (text("estimate") !== String(saved.estimatedGuestCount ?? ""))
      input.estimatedGuestCount = text("estimate")
        ? Number(text("estimate"))
        : null;
    if (!Object.keys(input).length) {
      setFeedback({
        section: "details",
        notice: "Wedding details are up to date.",
      });
      return;
    }
    void save("details", () => patch("", input), "Wedding details saved.");
  }
  function saveGuests(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const date = String(fields.get("deadlineDate") ?? "");
    const time = String(fields.get("deadlineTime") ?? "");
    if (Boolean(date) !== Boolean(time)) {
      setFeedback({
        section: "guests",
        error: "Enter both a deadline date and time, or clear both fields.",
      });
      return;
    }
    const value = date ? date + "T" + time : "";
    const changes: typeof guestChanges = {
      defaultAdditionalGuests: Number(fields.get("allowance")),
    };
    if (value !== deadlineLocal) {
      try {
        changes.rsvpDeadlineAt = value
          ? localInstant(date, time, saved.timezone)
          : null;
      } catch (error) {
        setFeedback({
          section: "guests",
          error:
            error instanceof Error ? error.message : "Choose a valid deadline.",
        });
        return;
      }
      setFeedback(undefined);
      setGuestChanges(changes);
      setConfirm("rsvp");
      return;
    }
    void save(
      "guests",
      () => patch("/settings", changes),
      "Guest settings saved.",
    );
  }
  function saveCategories(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const categories = Object.fromEntries(
      categoryRows.map(([key]) => [
        key,
        String(values.get(key) ?? "")
          .split("\n")
          .map((name) => name.trim())
          .filter(Boolean),
      ]),
    );
    void save(
      "categories",
      () => patch("/settings", categories),
      "Custom categories saved.",
    );
  }

  return (
    <div className="workspace-page">
      <WorkspacePageHeader
        title="Settings"
        description="Manage your wedding details, guest preferences and workspace access."
      />
      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[13rem_minmax(0,1fr)]">
        <nav
          aria-label="Wedding settings sections"
          className="workspace-card flex flex-wrap gap-1 lg:grid lg:gap-0"
        >
          {[
            ["#details", "Wedding details"],
            ["#images", "Wedding images"],
            ["#guests", "Guest & RSVP"],
            ["#categories", "Custom categories"],
            ["#workspace", "Workspace access"],
          ].map(([href, label]) => (
            <a
              key={href}
              href={href}
              className="flex min-h-11 items-center rounded-md px-3 text-sm font-medium hover:bg-primary-tint"
            >
              {label}
            </a>
          ))}
        </nav>
        <div className="w-full max-w-4xl space-y-5">
          <section id="details" className="workspace-card scroll-mt-24">
            <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
              <h2 className="section-title">Wedding details</h2>
              <span className="rounded-full bg-primary-tint px-3 py-1 text-sm text-primary">
                {saved.status === "COMPLETED" ? "Completed" : "Planning"}
              </span>
            </div>
            <form className="space-y-4" onSubmit={saveDetails}>
              <label className="block text-sm font-medium">
                Wedding title
                <input
                  name="title"
                  required
                  maxLength={120}
                  defaultValue={saved.title}
                  className={inputClass}
                />
              </label>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <label className="block text-sm font-medium">
                  Partner one name
                  <input
                    name="partnerOneName"
                    required
                    maxLength={100}
                    defaultValue={saved.couple.partnerOneName}
                    className={inputClass}
                  />
                </label>
                <label className="block text-sm font-medium">
                  Partner two name
                  <input
                    name="partnerTwoName"
                    required
                    maxLength={100}
                    defaultValue={saved.couple.partnerTwoName}
                    className={inputClass}
                  />
                </label>
                <label className="block text-sm font-medium">
                  Wedding date
                  <input
                    name="date"
                    type="date"
                    defaultValue={saved.weddingDate}
                    className={inputClass}
                  />
                </label>
                <label className="block text-sm font-medium">
                  Wedding time zone
                  <input
                    name="timezone"
                    list="wedding-timezones"
                    required
                    maxLength={100}
                    defaultValue={saved.timezone}
                    className={inputClass}
                  />
                </label>
                <datalist id="wedding-timezones">
                  {[
                    ...new Set([
                      saved.timezone,
                      "Asia/Kolkata",
                      "UTC",
                      ...timezones,
                    ]),
                  ].map((zone) => (
                    <option key={zone} value={zone} />
                  ))}
                </datalist>
                <label className="block text-sm font-medium">
                  City
                  <input
                    name="city"
                    maxLength={100}
                    defaultValue={saved.location?.city}
                    className={inputClass}
                  />
                </label>
              </div>
              <details className="rounded-lg border p-3">
                <summary className="cursor-pointer text-sm font-medium">
                  More wedding details
                </summary>
                <div className="mt-3 grid gap-4 sm:grid-cols-2">
                  <label className="block text-sm font-medium">
                    Tradition
                    <input
                      name="tradition"
                      maxLength={120}
                      defaultValue={saved.tradition}
                      className={inputClass}
                    />
                  </label>
                  <label className="block text-sm font-medium">
                    Estimated guests
                    <input
                      name="estimate"
                      type="number"
                      min={0}
                      step={1}
                      defaultValue={saved.estimatedGuestCount}
                      className={inputClass}
                    />
                  </label>
                  <label className="block text-sm font-medium sm:col-span-2">
                    Description
                    <textarea
                      name="description"
                      maxLength={2000}
                      defaultValue={saved.description}
                      rows={3}
                      className={inputClass}
                    />
                  </label>
                </div>
              </details>
              <p className="text-sm text-muted-foreground">
                Existing events and your published website address stay the same
                when you save.
              </p>
              {feedbackFor("details")}
              <button className={primary} disabled={!!pending}>
                {pending === "details" ? "Saving…" : "Save wedding details"}
              </button>
            </form>
          </section>

          <section
            id="images"
            className="workspace-card scroll-mt-24 space-y-3"
          >
            <h2 className="section-title">Wedding images</h2>
            <p className="text-sm text-muted-foreground">
              These images stay private unless you choose to use the cover on a
              published website.
            </p>
            {!storageEnabled && (
              <p className="text-sm text-muted-foreground">
                Image uploads require configured private storage.
              </p>
            )}
            {feedbackFor("images")}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {(
                [
                  ["coverAssetId", "WEDDING_COVER", "Wedding cover"],
                  ["coupleAssetId", "COUPLE_PHOTO", "Couple photograph"],
                ] as const
              ).map(([field, purpose, label]) => (
                <form
                  key={field}
                  className="min-w-0 space-y-3 rounded-lg border p-3"
                  onSubmit={(event) => {
                    event.preventDefault();
                    const form = event.currentTarget;
                    const image = new FormData(form).get("image");
                    if (!(image instanceof File) || !image.size) return;
                    void save(
                      "images",
                      async () => {
                        const id = await uploadImage(image, { purpose });
                        const result = await patch("", { [field]: id });
                        form.reset();
                        return result;
                      },
                      label + " saved.",
                    );
                  }}
                >
                  <label className="block text-sm font-medium">
                    {label}
                    <input
                      type="file"
                      name="image"
                      required
                      accept="image/jpeg,image/png,image/webp"
                      className={inputClass}
                      disabled={!storageEnabled || !!pending}
                    />
                  </label>
                  <div className="flex flex-wrap gap-2">
                    <button
                      className={primary}
                      disabled={!storageEnabled || !!pending}
                    >
                      Save image
                    </button>
                    {saved[field] && (
                      <button
                        type="button"
                        className={secondary}
                        disabled={!!pending}
                        onClick={() =>
                          void save(
                            "images",
                            () => patch("", { [field]: null }),
                            label + " removed.",
                          )
                        }
                      >
                        Remove image
                      </button>
                    )}
                  </div>
                </form>
              ))}
            </div>
          </section>

          <section
            id="guests"
            className="workspace-card scroll-mt-24 space-y-3"
          >
            <h2 className="section-title">Guest & RSVP settings</h2>
            <form className="space-y-4" onSubmit={saveGuests}>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <label className="block text-sm font-medium">
                  Default additional guests
                  <input
                    name="allowance"
                    type="number"
                    required
                    min={0}
                    max={50}
                    step={1}
                    defaultValue={saved.settings.defaultAdditionalGuests}
                    className={inputClass}
                  />
                </label>
                <label className="block text-sm font-medium">
                  RSVP deadline date
                  <input
                    key={deadlineLocal + "-date"}
                    name="deadlineDate"
                    type="date"
                    defaultValue={deadlineLocal.slice(0, 10)}
                    className={inputClass}
                  />
                </label>
                <label className="block text-sm font-medium">
                  RSVP deadline time
                  <input
                    key={deadlineLocal + "-time"}
                    name="deadlineTime"
                    type="time"
                    defaultValue={deadlineLocal.slice(11)}
                    className={inputClass}
                  />
                </label>
              </div>
              <p className="text-sm text-muted-foreground">
                The allowance applies to new guest groups. Deadline time is in{" "}
                {saved.timezone}. Clear both deadline fields to let guests edit
                RSVPs without a wedding-wide deadline.
              </p>
              {feedbackFor("guests")}
              <button className={primary} disabled={!!pending}>
                Save guest settings
              </button>
            </form>
          </section>

          <section
            id="categories"
            className="workspace-card scroll-mt-24 space-y-3"
          >
            <h2 className="section-title">Custom categories</h2>
            <p className="text-sm text-muted-foreground">
              Enter one custom category per line. Historical record labels are
              preserved.
            </p>
            <form className="space-y-4" onSubmit={saveCategories}>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                {categoryRows.map(([key, label]) => (
                  <label key={key} className="block text-sm font-medium">
                    {label}
                    <textarea
                      rows={4}
                      name={key}
                      defaultValue={saved.settings[key].join("\n")}
                      className={inputClass}
                    />
                  </label>
                ))}
              </div>
              {feedbackFor("categories")}
              <button className={primary} disabled={!!pending}>
                Save categories
              </button>
            </form>
          </section>

          <section
            id="workspace"
            className="workspace-card scroll-mt-24 space-y-4"
          >
            <h2 className="section-title">Workspace access</h2>
            <div className="flex flex-wrap gap-2">
              <Link className={secondary} href="/account">
                My profile
              </Link>
              <Link className={secondary} href="/website">
                Website settings
              </Link>
              <Link className={secondary} href="/gallery">
                Gallery sharing and storage
              </Link>
              <Link className={secondary} href="/invitations">
                Guest invitation access
              </Link>
            </div>
            {admin && saved.status === "PLANNING" && (
              <div className="space-y-2 border-t pt-4">
                <h3 className="card-title">Wedding completion</h3>
                <p className="text-sm text-muted-foreground">
                  Mark planning complete and keep access to your workspace.
                </p>
                <button
                  type="button"
                  className={secondary}
                  onClick={() => setConfirm("completion")}
                  disabled={!!pending}
                >
                  Mark wedding completed
                </button>
              </div>
            )}
            {feedbackFor("completion")}
            {admin && (
              <div className="space-y-2 border-t pt-4">
                <h3 className="card-title">Delete wedding workspace</h3>
                <p className="text-sm text-muted-foreground">
                  End organizer and guest access and schedule removal of the
                  wedding’s data and photos.
                </p>
                <button
                  type="button"
                  className={secondary}
                  onClick={() => setDeleteOpen(true)}
                  disabled={!!pending}
                >
                  Request wedding deletion
                </button>
              </div>
            )}
          </section>
        </div>
      </div>
      {confirm && (
        <GuestDialog
          title={
            confirm === "rsvp"
              ? "Change the RSVP deadline?"
              : "Mark this wedding completed?"
          }
          close={() => setConfirm(undefined)}
          pending={!!pending}
        >
          <div className="space-y-4">
            <p className="text-sm">
              {confirm === "rsvp"
                ? "This affects all existing invitations. Organizers can still update RSVPs through Invitations & RSVP."
                : "The workspace remains accessible after completion."}
            </p>
            {feedbackFor(confirm === "rsvp" ? "guests" : "completion")}
            <button
              type="button"
              className={primary}
              disabled={!!pending}
              onClick={() => {
                if (confirm === "rsvp")
                  void save(
                    "guests",
                    () => patch("/settings", guestChanges),
                    "Guest settings saved.",
                  );
                else
                  void save(
                    "completion",
                    () => patch("/complete", {}, "POST"),
                    "Wedding marked completed.",
                  );
              }}
            >
              {confirm === "rsvp" ? "Save RSVP deadline" : "Confirm completion"}
            </button>
          </div>
        </GuestDialog>
      )}
      {deleteOpen && (
        <DeleteConfirmation
          kind="wedding"
          close={() => setDeleteOpen(false)}
          accepted={() => router.replace("/welcome")}
        />
      )}
    </div>
  );
}
