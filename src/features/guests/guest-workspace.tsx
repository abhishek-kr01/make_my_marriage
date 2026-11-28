"use client";
import { useState, type FormEvent } from "react";
import Image from "next/image";
import { ChevronRight, UserPlus } from "lucide-react";
import { accountInputClass } from "@/features/auth/auth-fields";
import {
  organizerRequest,
  primary,
  secondary,
} from "@/features/organizers/organizer-client";
import { titleCase } from "@/features/planning/planning-display";
import {
  familySides,
  invitationStates,
  rsvpStatuses,
  type GuestDto,
  type GuestInvitationView,
  type GuestStats,
} from "@/shared/contracts/guests";
import type { Page } from "@/shared/contracts/organizers";
import type { EventDTO } from "@/shared/contracts/planning";
import { GuestDialog } from "./guest-dialog";
import { GuestForm } from "./guest-form";
import { ImportGuests } from "./import-guests";
import { GuestCampaignForm, GuestCampaignPanel } from "./guest-campaign-panel";

type Editor =
  | { type: "create" | "import" | "email" | "issue" }
  | {
      type:
        | "details"
        | "edit"
        | "delete"
        | "preview"
        | "share"
        | "override"
        | "rotate"
        | "revoke"
        | "history";
      guest: GuestDto;
    };
type Delivery = {
  id: string;
  recipientEmail: string;
  status: string;
  purpose: string;
};
const api = "/api/v1/guests";
const selectClass =
  "min-h-11 max-w-full rounded-md border bg-card px-3 text-sm";
const card = "min-w-0 rounded-xl border bg-card p-4";
const titles = {
  create: "Add guest group",
  import: "Import guest CSV",
  email: "Email guests",
  issue: "Issue selected invitations",
  details: "Guest details",
  edit: "Edit guest group",
  delete: "Delete guest group",
  preview: "Invitation preview",
  share: "Share invitation privately",
  override: "Record an RSVP",
  rotate: "Replace invitation link",
  revoke: "Revoke invitation",
  history: "Email delivery history",
};
const options = (values: readonly string[]) =>
  values.map((value) => (
    <option key={value} value={value}>
      {titleCase(value)}
    </option>
  ));
export function GuestWorkspace({
  initial,
  initialStats,
  events,
  invitations,
  defaultAllowance,
}: {
  initial: Page<GuestDto>;
  initialStats: GuestStats;
  events: EventDTO[];
  invitations: boolean;
  defaultAllowance: number;
}) {
  const [rows, setRows] = useState(initial);
  const [stats, setStats] = useState(initialStats);
  const [selected, setSelected] = useState<string[]>([]);
  const [filters, setFilters] = useState<Record<string, string>>({});
  const [tab, setTab] = useState<"invitations" | "responses" | "campaigns">(
    "invitations",
  );
  const [editor, setEditor] = useState<Editor | null>(null);
  const [pending, setPending] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [dialogError, setDialogError] = useState("");
  const [notice, setNotice] = useState("");
  const [preview, setPreview] = useState<GuestInvitationView>();
  const [share, setShare] = useState<{
    url: string;
    qr: string;
    expiresAt?: string;
  }>();
  const [delivery, setDelivery] = useState<Delivery[]>();
  const [overrideStatus, setOverrideStatus] = useState("PENDING");
  const guest = editor && "guest" in editor ? editor.guest : undefined;
  async function load(query = filters, page = 1) {
    setLoading(true);
    setError("");
    try {
      const [groups, totals] = await Promise.all([
        organizerRequest<Page<GuestDto>>(
          api + "?" + new URLSearchParams({ ...query, page: String(page) }),
        ),
        organizerRequest<{ data: GuestStats }>(api + "/stats"),
      ]);
      setRows(groups);
      setStats(totals.data);
    } catch (problem) {
      setError(
        problem instanceof Error ? problem.message : "Unable to load guests.",
      );
    } finally {
      setLoading(false);
    }
  }
  function filter(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const query = Object.fromEntries(
      [...new FormData(event.currentTarget)]
        .map(([key, value]) => [key, String(value).trim()])
        .filter(([, value]) => value),
    );
    setFilters(query);
    setSelected([]);
    void load(query);
  }
  function open(value: Editor | null) {
    setDialogError("");
    setPreview(undefined);
    setShare(undefined);
    setDelivery(undefined);
    setEditor(value);
    if (value && "guest" in value) setOverrideStatus(value.guest.rsvp.status);
  }
  async function work(action: () => Promise<void>) {
    setPending(true);
    setDialogError("");
    try {
      await action();
    } catch (problem) {
      setDialogError(
        problem instanceof Error
          ? problem.message
          : "Unable to complete this action.",
      );
    } finally {
      setPending(false);
    }
  }
  function refresh(message: string) {
    open(null);
    setNotice(message);
    setSelected([]);
    void load(filters, rows.meta.page);
  }
  function save(payload: unknown) {
    void work(async () => {
      await organizerRequest(
        api + (guest ? "/" + guest.id : ""),
        guest ? "PATCH" : "POST",
        payload,
      );
      refresh(guest ? "Guest group updated." : "Guest group added.");
    });
  }
  function showPreview(row: GuestDto) {
    open({ type: "preview", guest: row });
    void work(async () =>
      setPreview(
        (
          await organizerRequest<{ data: GuestInvitationView }>(
            api + "/" + row.id + "/invitation/preview",
          )
        ).data,
      ),
    );
  }
  function showShare(row: GuestDto) {
    open({ type: "share", guest: row });
    void work(async () => {
      const { data } = await organizerRequest<{
        data: { url: string; expiresAt?: string };
      }>(api + "/" + row.id + "/invitation/share", "POST");
      const { toDataURL } = await import("qrcode");
      const qr = await toDataURL(data.url, {
        width: 256,
        margin: 2,
        errorCorrectionLevel: "M",
      });
      setShare({ ...data, qr });
    });
  }
  function history(row: GuestDto) {
    open({ type: "history", guest: row });
    void work(async () =>
      setDelivery(
        (
          await organizerRequest<Page<Delivery>>(
            api + "/" + row.id + "/email-deliveries?limit=100",
          )
        ).data,
      ),
    );
  }
  function invitationAction(
    row: GuestDto,
    action: "issue" | "rotate" | "revoke",
  ) {
    void work(async () => {
      await organizerRequest(
        api +
          "/" +
          row.id +
          "/invitation" +
          (action === "issue" ? "" : "/" + action),
        "POST",
      );
      refresh(
        action === "revoke"
          ? "Invitation revoked."
          : action === "rotate"
            ? "A new link is ready. The previous link is invalid."
            : "Invitation issued. You can share it privately.",
      );
    });
  }
  async function batch() {
    await work(async () => {
      const { data } = await organizerRequest<{
        data: { items: { status: string }[] };
      }>("/api/v1/invitations/issue-batch", "POST", { guestIds: selected });
      const issued = data.items.filter((row) => row.status === "ISSUED").length;
      refresh(
        issued +
          " invitations ready · " +
          (data.items.length - issued) +
          " skipped.",
      );
    });
  }
  function override(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!guest) return;
    const form = new FormData(event.currentTarget),
      message = String(form.get("message") ?? "").trim();
    void work(async () => {
      await organizerRequest(api + "/" + guest.id + "/rsvp", "PUT", {
        status: overrideStatus,
        additionalGuests:
          overrideStatus === "ACCEPTED" ? Number(form.get("count")) : 0,
        expectedRevision: guest.revision,
        ...(message ? { message } : {}),
      });
      refresh("Organizer RSVP saved.");
    });
  }
  const all =
    rows.data.length > 0 && rows.data.every((row) => selected.includes(row.id));
  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-editorial text-4xl sm:text-5xl">
            {invitations ? "Invitations & RSVP" : "Guests"}
          </h1>
          <p className="text-muted-foreground">
            {invitations
              ? "Track invitation access, guest responses, and email delivery."
              : "Each guest group has one invitation and one RSVP."}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {invitations ? (
            <>
              <button
                className={secondary}
                disabled={!selected.length}
                onClick={() => open({ type: "issue" })}
              >
                Issue selected
              </button>
              <button
                className={primary}
                onClick={() => open({ type: "email" })}
              >
                Send emails
              </button>
            </>
          ) : (
            <>
              <a
                className={secondary}
                href={"/api/v1/reports/guests?" + new URLSearchParams(filters)}
                download
              >
                Export CSV
              </a>
              <button
                className={secondary}
                onClick={() => open({ type: "import" })}
              >
                Import CSV
              </button>
              <button
                className={primary}
                onClick={() => open({ type: "create" })}
              >
                <UserPlus size={18} aria-hidden="true" />
                Add guest
              </button>
            </>
          )}
        </div>
      </header>
      {notice && (
        <p
          role="status"
          className="rounded-md border bg-primary-tint p-3 text-sm text-primary"
        >
          {notice}
        </p>
      )}
      <section
        aria-label="Guest totals"
        className="grid grid-cols-2 gap-3 xl:grid-cols-4"
      >
        {(
          [
            ["Guest groups", stats.totalRecords],
            ["Issued invitations", stats.issued],
            [
              "RSVP response rate",
              stats.responseRate === null
                ? "—"
                : Math.round(stats.responseRate * 10) / 10 + "%",
            ],
            ["Confirmed attendees", stats.confirmedAttendees],
          ] as const
        ).map(([label, value]) => (
          <div className={card} key={label}>
            <p className="text-xs text-muted-foreground">{label}</p>
            <p className="font-editorial text-2xl">{value}</p>
          </div>
        ))}
      </section>
      {invitations && (
        <div className="flex flex-wrap gap-2 border-b pb-3">
          {(
            [
              ["invitations", "Invitations"],
              ["responses", "RSVP responses"],
              ["campaigns", "Email campaigns"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              className={tab === id ? primary : secondary}
              aria-pressed={tab === id}
              onClick={() => setTab(id)}
            >
              {label}
            </button>
          ))}
        </div>
      )}
      {invitations && tab === "campaigns" ? (
        <GuestCampaignPanel />
      ) : (
        <>
          {invitations && tab === "responses" && (
            <section
              className={card + " space-y-3"}
              aria-label="Attendance by event"
            >
              <h2 className="font-semibold">Attendance by event</h2>
              <p className="text-sm">
                {stats.accepted} accepted · {stats.declined} declined ·{" "}
                {stats.pending} awaiting a response
              </p>
              <div className="flex flex-wrap gap-2">
                <a
                  className={secondary}
                  href="/api/v1/reports/rsvp-summary"
                  download
                >
                  Export RSVP summary
                </a>
                <a
                  className={secondary}
                  href="/api/v1/reports/confirmed-guests"
                  download
                >
                  Export confirmed groups
                </a>
              </div>
              <ul className="divide-y">
                {stats.byEvent.map((row) => (
                  <li
                    key={row.eventId}
                    className="flex flex-wrap justify-between gap-2 py-2 text-sm"
                  >
                    <span>
                      {events.find((event) => event.id === row.eventId)?.name ??
                        "Event"}
                    </span>
                    <span>
                      {row.issued} issued · {row.confirmedAttendees} attending
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}
          <form
            key={Object.keys(filters).length ? "filters" : "clear"}
            className={card + " flex flex-wrap items-end gap-3"}
            onSubmit={filter}
          >
            <label className="block min-w-0 max-w-full text-xs font-semibold">
              Search
              <input
                type="search"
                name="q"
                className={accountInputClass}
                maxLength={100}
                defaultValue={filters.q}
              />
            </label>
            <label className="block min-w-0 max-w-full text-xs font-semibold">
              Category
              <input
                name="category"
                className={accountInputClass}
                maxLength={80}
                defaultValue={filters.category}
              />
            </label>
            <label className="grid max-w-full gap-1 text-xs font-semibold">
              Family side
              <select
                className={selectClass}
                name="familySide"
                defaultValue={filters.familySide}
              >
                <option value="">All sides</option>
                {options(familySides)}
              </select>
            </label>
            <label className="grid max-w-full gap-1 text-xs font-semibold">
              Event
              <select
                className={selectClass}
                name="eventId"
                defaultValue={filters.eventId}
              >
                <option value="">All events</option>
                {events.map((row) => (
                  <option key={row.id} value={row.id}>
                    {row.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="grid max-w-full gap-1 text-xs font-semibold">
              Invitation status
              <select
                className={selectClass}
                name="invitationState"
                defaultValue={filters.invitationState}
              >
                <option value="">All invitations</option>
                {options(invitationStates)}
              </select>
            </label>
            <label className="grid max-w-full gap-1 text-xs font-semibold">
              RSVP status
              <select
                className={selectClass}
                name="rsvpStatus"
                defaultValue={filters.rsvpStatus}
              >
                <option value="">All responses</option>
                {options(rsvpStatuses)}
              </select>
            </label>
            <button className={secondary} disabled={loading}>
              Apply filters
            </button>
            {Object.keys(filters).length > 0 && (
              <button
                type="button"
                className={secondary}
                onClick={() => {
                  setFilters({});
                  setSelected([]);
                  void load({});
                }}
              >
                Clear filters
              </button>
            )}
          </form>
          {error && (
            <div className={card}>
              <p role="alert" className="text-destructive">
                {error}
              </p>
              <button
                className={secondary}
                onClick={() => void load(filters, rows.meta.page)}
              >
                Retry
              </button>
            </div>
          )}
          {loading ? (
            <p role="status" className={card}>
              Loading guest groups…
            </p>
          ) : rows.data.length ? (
            <section className="rounded-xl border bg-card">
              {invitations && (
                <label className="flex min-h-11 items-center gap-2 border-b p-3 text-sm">
                  <input
                    type="checkbox"
                    checked={all}
                    onChange={(event) =>
                      setSelected(
                        event.target.checked
                          ? rows.data.map((row) => row.id)
                          : [],
                      )
                    }
                  />
                  Select this page · {selected.length} selected
                </label>
              )}
              <ul className="divide-y">
                {rows.data.map((row) => (
                  <li
                    className="grid items-center gap-3 p-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,1.5fr)_minmax(0,1fr)_auto]"
                    key={row.id}
                  >
                    <div className="flex min-w-0 items-start gap-3">
                      {invitations && (
                        <input
                          type="checkbox"
                          aria-label={"Select " + row.name}
                          className="mt-1"
                          checked={selected.includes(row.id)}
                          onChange={(event) =>
                            setSelected(
                              event.target.checked
                                ? [...selected, row.id]
                                : selected.filter((id) => id !== row.id),
                            )
                          }
                        />
                      )}
                      <div className="min-w-0">
                        <p className="break-words font-semibold">{row.name}</p>
                        <p className="break-all text-sm text-muted-foreground">
                          {row.email ?? row.phone ?? "No contact details"}
                        </p>
                      </div>
                    </div>
                    <div className="min-w-0 text-sm">
                      <p className="break-words">
                        {events
                          .filter((event) =>
                            row.invitedEventIds.includes(event.id),
                          )
                          .map((event) => event.name)
                          .join(", ") || "No events assigned"}
                      </p>
                      <p className="text-muted-foreground">
                        {row.confirmedAttendees} confirmed ·{" "}
                        {row.maxAdditionalGuests} max additional
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2 text-xs">
                      <span className="rounded-full bg-primary-tint px-2 py-1 text-primary">
                        {titleCase(row.invitationState)}
                      </span>
                      <span className="rounded-full bg-secondary px-2 py-1">
                        {titleCase(row.rsvp.status)}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {invitations && tab === "responses" ? (
                        <button
                          className={secondary}
                          onClick={() => open({ type: "override", guest: row })}
                        >
                          Record RSVP
                        </button>
                      ) : invitations ? (
                        <>
                          <button
                            className={secondary}
                            onClick={() => showPreview(row)}
                          >
                            Preview
                          </button>
                          {row.invitationState === "ISSUED" && (
                            <button
                              className={secondary}
                              onClick={() => showShare(row)}
                            >
                              Share / QR
                            </button>
                          )}
                          <button
                            className={secondary}
                            onClick={() =>
                              open({ type: "details", guest: row })
                            }
                          >
                            Details
                          </button>
                        </>
                      ) : (
                        <button
                          className={secondary}
                          onClick={() => open({ type: "details", guest: row })}
                        >
                          Details <ChevronRight size={15} />
                        </button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          ) : (
            <p className={card}>
              {Object.keys(filters).length
                ? "No guest groups match these filters."
                : "No guest groups yet. Add a guest or import a CSV."}
            </p>
          )}
          {rows.meta.totalPages > 1 && (
            <div className="flex flex-wrap items-center gap-3">
              <button
                className={secondary}
                disabled={rows.meta.page <= 1 || loading}
                onClick={() => {
                  setSelected([]);
                  void load(filters, rows.meta.page - 1);
                }}
              >
                Previous
              </button>
              <span>
                Page {rows.meta.page} of {rows.meta.totalPages}
              </span>
              <button
                className={secondary}
                disabled={rows.meta.page >= rows.meta.totalPages || loading}
                onClick={() => {
                  setSelected([]);
                  void load(filters, rows.meta.page + 1);
                }}
              >
                Next
              </button>
            </div>
          )}
        </>
      )}
      {editor && (
        <GuestDialog
          title={titles[editor.type]}
          pending={pending}
          close={() => open(null)}
        >
          {dialogError && (
            <p
              role="alert"
              className="mb-3 rounded-md border border-destructive/30 p-3 text-sm text-destructive"
            >
              {dialogError}
            </p>
          )}
          {(editor.type === "create" || editor.type === "edit") && (
            <GuestForm
              row={guest}
              events={events}
              defaultAllowance={defaultAllowance}
              pending={pending}
              save={save}
              close={() => open(null)}
            />
          )}
          {editor.type === "import" && (
            <ImportGuests done={() => refresh("Guest list updated.")} />
          )}
          {editor.type === "email" && (
            <GuestCampaignForm
              ids={selected}
              created={() => {
                open(null);
                setTab("campaigns");
                setNotice("Campaign queued.");
              }}
            />
          )}
          {editor.type === "issue" && (
            <div className="space-y-3">
              <p>
                Generate links for {selected.length} selected groups. This does
                not send email.
              </p>
              <button
                className={primary}
                disabled={pending}
                onClick={() => void batch()}
              >
                Confirm issuance
              </button>
            </div>
          )}
          {editor.type === "details" && guest && (
            <div className="space-y-3">
              <h3 className="break-words font-editorial text-2xl">
                {guest.name}
              </h3>
              <p className="break-all text-sm">
                {[
                  guest.email,
                  guest.phone,
                  guest.category,
                  titleCase(guest.familySide),
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
              <p className="text-sm">
                {titleCase(guest.invitationState)} · RSVP{" "}
                {titleCase(guest.rsvp.status)} · {guest.confirmedAttendees}{" "}
                confirmed
              </p>
              {guest.notes && (
                <p className="break-words whitespace-pre-wrap text-sm">
                  {guest.notes}
                </p>
              )}
              <div className="flex flex-wrap gap-2">
                <button
                  className={primary}
                  onClick={() => open({ type: "edit", guest })}
                >
                  Edit group
                </button>
                <button
                  className={secondary}
                  onClick={() => showPreview(guest)}
                >
                  Preview invitation
                </button>
                <button
                  className={secondary}
                  onClick={() => open({ type: "override", guest })}
                >
                  Record RSVP
                </button>
                <button className={secondary} onClick={() => history(guest)}>
                  Email history
                </button>
                {guest.invitationState === "ISSUED" && (
                  <>
                    <button
                      className={secondary}
                      onClick={() => showShare(guest)}
                    >
                      Share / QR
                    </button>
                    <button
                      className={secondary}
                      onClick={() => open({ type: "revoke", guest })}
                    >
                      Revoke link
                    </button>
                  </>
                )}
                {guest.invitationState !== "DRAFT" && (
                  <button
                    className={secondary}
                    onClick={() => open({ type: "rotate", guest })}
                  >
                    Replace link
                  </button>
                )}
                <button
                  className={secondary + " text-destructive"}
                  onClick={() => open({ type: "delete", guest })}
                >
                  Delete group
                </button>
              </div>
            </div>
          )}
          {editor.type === "preview" && guest && (
            <div className="space-y-4">
              {pending && <p role="status">Loading invitation preview…</p>}
              {preview && (
                <>
                  <p className="font-editorial text-2xl">
                    {preview.weddingTitle}
                  </p>
                  <p className="break-words">Dear {preview.recipientName},</p>
                  {preview.invitationMessage && (
                    <p className="break-words whitespace-pre-wrap">
                      {preview.invitationMessage}
                    </p>
                  )}
                  {preview.events.length ? (
                    <ul className="list-disc pl-5">
                      {preview.events.map((event) => (
                        <li key={event.id}>
                          {event.name} · {event.localStartDate}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p>No assigned events are eligible for invitation.</p>
                  )}
                  {guest.invitationState === "DRAFT" && (
                    <button
                      className={primary}
                      disabled={pending || !preview.events.length}
                      onClick={() => invitationAction(guest, "issue")}
                    >
                      Generate invitation
                    </button>
                  )}
                  {guest.invitationState === "ISSUED" && (
                    <button
                      className={secondary}
                      onClick={() => showShare(guest)}
                    >
                      Share / QR
                    </button>
                  )}
                </>
              )}
            </div>
          )}
          {editor.type === "share" && guest && (
            <div className="space-y-4">
              <p>
                Anyone with this link can access this group’s invitation. Share
                it privately.
              </p>
              {pending && <p role="status">Preparing the link…</p>}
              {share && (
                <>
                  <p className="text-sm text-muted-foreground">
                    Invitation ending in {share.url.slice(-4)}
                    {share.expiresAt
                      ? " · Expires " +
                        new Date(share.expiresAt).toLocaleDateString("en-IN")
                      : ""}
                  </p>
                  <Image
                    src={share.qr}
                    width={256}
                    height={256}
                    unoptimized
                    alt="Personal invitation QR code"
                    className="max-w-full rounded-md border"
                  />
                  <div className="flex flex-wrap gap-2">
                    <button
                      className={primary}
                      onClick={() =>
                        void work(async () => {
                          await navigator.clipboard.writeText(share.url);
                          setNotice("Invitation link copied.");
                        })
                      }
                    >
                      Copy link
                    </button>
                    <a
                      className={secondary}
                      target="_blank"
                      rel="noopener noreferrer"
                      href={
                        "https://wa.me/?text=" +
                        encodeURIComponent(
                          "Here is your private wedding invitation: " +
                            share.url,
                        )
                      }
                    >
                      Share via WhatsApp
                    </a>
                    <a
                      className={secondary}
                      href={share.qr}
                      download="wedding-invitation.png"
                    >
                      Download QR
                    </a>
                  </div>
                  {notice === "Invitation link copied." && (
                    <p role="status">{notice}</p>
                  )}
                </>
              )}
              {!share && !pending && (
                <button
                  className={secondary}
                  onClick={() => open({ type: "rotate", guest })}
                >
                  Replace invitation link
                </button>
              )}
            </div>
          )}
          {(editor.type === "revoke" ||
            editor.type === "rotate" ||
            editor.type === "delete") &&
            guest && (
              <div className="space-y-3">
                <p className="break-words">
                  {editor.type === "delete"
                    ? "Delete " +
                      guest.name +
                      " and remove the group from current attendance?"
                    : editor.type === "revoke"
                      ? "Revoke this link and remove the group from current attendance?"
                      : "Generate a replacement and invalidate the previous link? The RSVP is kept."}
                </p>
                <button
                  className={primary}
                  disabled={pending}
                  onClick={() =>
                    editor.type === "delete"
                      ? void work(async () => {
                          await organizerRequest(
                            api +
                              "/" +
                              guest.id +
                              "?expectedRevision=" +
                              guest.revision,
                            "DELETE",
                          );
                          refresh("Guest group deleted.");
                        })
                      : invitationAction(
                          guest,
                          editor.type as "rotate" | "revoke",
                        )
                  }
                >
                  Confirm{" "}
                  {editor.type === "rotate"
                    ? "replacement"
                    : editor.type === "revoke"
                      ? "revocation"
                      : "deletion"}
                </button>
              </div>
            )}
          {editor.type === "override" && guest && (
            <form onSubmit={override} className="space-y-4">
              <p className="break-words">{guest.name}</p>
              <p className="text-sm text-muted-foreground">
                This records an organizer response, including after the guest
                deadline.
              </p>
              <label className="block text-sm font-semibold">
                Response
                <select
                  className={accountInputClass}
                  value={overrideStatus}
                  onChange={(event) => setOverrideStatus(event.target.value)}
                >
                  {options(rsvpStatuses)}
                </select>
              </label>
              {overrideStatus === "ACCEPTED" && (
                <label className="block text-sm font-semibold">
                  Additional guests
                  <input
                    name="count"
                    type="number"
                    min={0}
                    max={guest.maxAdditionalGuests}
                    defaultValue={guest.rsvp.additionalGuests}
                    required
                    className={accountInputClass}
                  />
                </label>
              )}
              <label className="block text-sm font-semibold">
                Guest message
                <textarea
                  name="message"
                  rows={3}
                  maxLength={1000}
                  defaultValue={guest.rsvp.message}
                  className={accountInputClass}
                />
              </label>
              <button className={primary} disabled={pending}>
                {pending ? "Saving…" : "Save RSVP"}
              </button>
            </form>
          )}
          {editor.type === "history" && (
            <div>
              {pending && <p role="status">Loading deliveries…</p>}
              {delivery?.length === 0 && <p>No delivery history yet.</p>}
              {delivery?.map((row) => (
                <p className="break-all border-b py-2 text-sm" key={row.id}>
                  {titleCase(row.purpose)} · {titleCase(row.status)} ·{" "}
                  {row.recipientEmail}
                </p>
              ))}
            </div>
          )}
          {guest && dialogError && (
            <button
              className={secondary + " mt-3"}
              disabled={pending}
              onClick={() =>
                void work(async () =>
                  open({
                    type: "details",
                    guest: (
                      await organizerRequest<{ data: GuestDto }>(
                        api + "/" + guest.id,
                      )
                    ).data,
                  }),
                )
              }
            >
              Reload guest
            </button>
          )}
        </GuestDialog>
      )}
    </div>
  );
}
