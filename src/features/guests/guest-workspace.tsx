"use client";

import { Notifications, notify } from "@/components/notifications";

import { WorkspacePageHeader } from "@/features/weddings/workspace-page-header";
import { useRef, useState, type ChangeEvent, type FormEvent } from "react";
import Image from "next/image";
import Link from "next/link";
import { Ellipsis, Search, SlidersHorizontal, UserPlus } from "lucide-react";
import { accountInputClass } from "@/features/auth/auth-fields";
import {
  organizerRequest,
  primary,
  secondary,
} from "@/features/organizers/organizer-client";
import { titleCase } from "@/features/planning/planning-display";
import {
  emailDeliveryLabels,
  emailFailureMessage,
} from "@/shared/contracts/email-delivery";
import {
  familySides,
  invitationStates,
  rsvpStatuses,
  type GuestDto,
  type GuestInvitationView,
  type GuestMatch,
  type GuestStats,
} from "@/shared/contracts/guests";
import type { Page } from "@/shared/contracts/organizers";
import type {
  CampaignInput,
  CampaignPreview,
  DeliveryState,
} from "@/shared/contracts/guest-mail";
import type { EventDTO } from "@/shared/contracts/planning";
import { GuestDialog } from "./guest-dialog";
import { GuestForm } from "./guest-form";
import { guestDescription } from "./guest-display";
import { ImportGuests } from "./import-guests";
import {
  GuestCampaignForm,
  GuestCampaignPanel,
  invitationEmailReasons,
  queueGuestCampaign,
} from "./guest-campaign-panel";

type Editor =
  | { type: "create" | "import" | "email" | "issue" | "reminders" }
  | {
      type:
        | "details"
        | "edit"
        | "delete"
        | "preview"
        | "share"
        | "guestEmail"
        | "reminder"
        | "override"
        | "rotate"
        | "revoke"
        | "history";
      guest: GuestDto;
      shareIntent?: "copy" | "whatsapp" | "qr";
    };
type Delivery = {
  id: string;
  recipientEmail: string;
  status: DeliveryState;
  purpose: string;
  createdAt: string;
  failureCode?: string;
};
function DeliveryHistory({
  delivery,
  pending,
  browse,
}: {
  delivery?: Page<Delivery>;
  pending: boolean;
  browse: (page: number) => void;
}) {
  if (pending)
    return (
      <p role="status" className="text-sm">
        Loading email history…
      </p>
    );
  if (!delivery) return null;
  if (delivery.data.length === 0)
    return <p className="text-sm">No delivery history yet.</p>;
  const { page, totalPages } = delivery.meta;
  return (
    <>
      <ul className="divide-y">
        {delivery.data.map((row) => (
          <li key={row.id} className="space-y-1 py-2 text-sm">
            <p>
              {titleCase(row.purpose)} · {emailDeliveryLabels[row.status]}
            </p>
            <p className="break-words text-muted-foreground">
              {row.recipientEmail} ·{" "}
              {new Date(row.createdAt).toLocaleDateString("en-IN")}
            </p>
            {row.failureCode && (
              <p className="text-muted-foreground">
                {emailFailureMessage(row.failureCode) ??
                  titleCase(row.failureCode)}
              </p>
            )}
          </li>
        ))}
      </ul>
      {totalPages > 1 && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button
            type="button"
            className={secondary}
            disabled={page === 1}
            onClick={() => browse(page - 1)}
          >
            Previous emails
          </button>
          <span className="text-sm">
            Page {page} of {totalPages}
          </span>
          <button
            type="button"
            className={secondary}
            disabled={page === totalPages}
            onClick={() => browse(page + 1)}
          >
            Next emails
          </button>
        </div>
      )}
    </>
  );
}
const api = "/api/v1/guests";
const guestEmailInput = (id: string): CampaignInput => ({
  type: "GUEST_INVITATION",
  selection: { mode: "SELECTED", guestIds: [id] },
});
const selectClass = "field-control max-w-full rounded-md border bg-card px-3";
const card = "workspace-card";
const titles = {
  create: "Add guest",
  import: "Import guest CSV",
  email: "Email guests",
  reminders: "Send RSVP reminders",
  reminder: "Send RSVP reminder",
  issue: "Issue selected invitations",
  details: "Guest details",
  edit: "Edit guest group",
  delete: "Delete guest group",
  preview: "Invitation preview",
  share: "Share invitation privately",
  guestEmail: "Send invitation",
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
type RowAction =
  | "preview"
  | "copy"
  | "whatsapp"
  | "qr"
  | "history"
  | "reminder"
  | "override"
  | "rotate"
  | "revoke";

function GuestRowMenu({
  row,
  responses,
  choose,
}: {
  row: GuestDto;
  responses: boolean;
  choose: (action: RowAction) => void;
}) {
  const actions: { label: string; action: RowAction }[] = [
    { label: "Preview invitation", action: "preview" },
  ];
  if (row.hasActiveInvitation) {
    actions.push(
      { label: "Copy invitation link", action: "copy" },
      { label: "Share via WhatsApp", action: "whatsapp" },
      { label: "View QR code", action: "qr" },
    );
  }
  actions.push({ label: "Email history", action: "history" });
  if (
    row.hasActiveInvitation &&
    row.email &&
    row.rsvp.status === "PENDING" &&
    !row.remindersOptedOut
  ) {
    actions.push({ label: "Send RSVP reminder", action: "reminder" });
  }
  if (!responses) actions.push({ label: "Record RSVP", action: "override" });
  if (row.invitationState !== "DRAFT")
    actions.push({ label: "Replace invitation link", action: "rotate" });
  if (row.invitationState === "ISSUED")
    actions.push({ label: "Revoke invitation link", action: "revoke" });
  return (
    <details
      className="relative shrink-0"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget))
          event.currentTarget.open = false;
      }}
      onKeyDown={(event) => {
        if (event.key !== "Escape" || !event.currentTarget.open) return;
        event.stopPropagation();
        event.currentTarget.open = false;
        event.currentTarget.querySelector("summary")?.focus();
      }}
    >
      <summary
        aria-label={
          "Actions for " +
          row.name +
          (guestDescription(row) ? ", " + guestDescription(row) : "")
        }
        className="grid size-11 cursor-pointer list-none place-items-center rounded-md border text-primary hover:bg-secondary [&::-webkit-details-marker]:hidden"
      >
        <Ellipsis size={20} aria-hidden="true" />
      </summary>
      <div className="absolute end-0 top-full z-20 mt-1 w-56 max-w-[calc(100vw-2*var(--workspace-gutter)-1.5rem-2px)] rounded-md border bg-card p-1 shadow-lg">
        {actions.map(({ label, action }) => (
          <button
            type="button"
            key={label}
            className="block min-h-11 w-full rounded px-3 text-left text-sm hover:bg-secondary"
            onClick={(event) => {
              const menu = event.currentTarget.closest("details");
              if (menu) {
                menu.open = false;
                menu.querySelector("summary")?.focus();
              }
              choose(action);
            }}
          >
            {label}
          </button>
        ))}
      </div>
    </details>
  );
}

export function GuestWorkspace({
  initial,
  initialStats,
  events,
  invitations,
  defaultAllowance,
  bulkEmailAllowed,
}: {
  initial: Page<GuestDto>;
  initialStats: GuestStats;
  events: EventDTO[];
  invitations: boolean;
  defaultAllowance: number;
  bulkEmailAllowed: boolean;
}) {
  const [rows, setRows] = useState(initial);
  const [stats, setStats] = useState(initialStats);
  const [selected, setSelected] = useState<string[]>([]);
  const [filters, setFilters] = useState<Record<string, string>>({});
  const [filterDraft, setFilterDraft] = useState<Record<string, string>>({});
  const [showFilters, setShowFilters] = useState(false);
  const searchInput = useRef<HTMLInputElement>(null);
  const filterLabels: Record<string, string> = {
    q: "Search",
    category: "Category",
    familySide: "Family side",
    eventId: "Event",
    invitationState: "Invitation",
    rsvpStatus: "RSVP",
  };
  const appliedFilters = Object.entries(filters);
  const extraFilterCount = appliedFilters.filter(([key]) => key !== "q").length;
  const [tab, setTab] = useState<"invitations" | "responses" | "campaigns">(
    "invitations",
  );
  const [editor, setEditor] = useState<Editor | null>(null);
  const [pending, setPending] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [dialogError, setDialogError] = useState("");
  const [preview, setPreview] = useState<GuestInvitationView>();
  const [share, setShare] = useState<{
    url: string;
    qr: string;
    expiresAt?: string;
  }>();
  const [delivery, setDelivery] = useState<Page<Delivery>>();
  const [duplicateReview, setDuplicateReview] = useState<{
    payload: Record<string, unknown>;
    matches: GuestMatch[];
  }>();
  const [emailPreview, setEmailPreview] = useState<CampaignPreview>();
  const emailRequestKey = useRef("");
  const [overrideStatus, setOverrideStatus] = useState("PENDING");
  const guest = editor && "guest" in editor ? editor.guest : undefined;
  const invitationEvents = events.filter(
    (event) =>
      event.localStartDate &&
      (event.status === "SCHEDULED" || event.status === "COMPLETED") &&
      (event.visibility === "INVITED_GUESTS" ||
        event.visibility === "PUBLISHED_WEBSITE"),
  );
  const needsEmail = Boolean(emailPreview?.reasons.EMAIL_REQUIRED);
  const needsEvent = Boolean(
    emailPreview?.reasons.EVENT_UNAVAILABLE ||
    (needsEmail &&
      !invitationEvents.some((event) =>
        guest?.invitedEventIds.includes(event.id),
      )),
  );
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
  function filterField(name: string) {
    return {
      name,
      value: filterDraft[name] ?? "",
      onChange(event: ChangeEvent<HTMLInputElement | HTMLSelectElement>) {
        const value = event.currentTarget.value;
        setFilterDraft((draft) => ({ ...draft, [name]: value }));
      },
    };
  }
  function applyQuery(values: Record<string, string>) {
    const query = Object.fromEntries(
      Object.entries(values)
        .map(([key, value]) => [key, value.trim()])
        .filter(([, value]) => value),
    );
    setFilters(query);
    setSelected([]);
    void load(query);
  }
  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    applyQuery({ ...filters, q: filterDraft.q ?? "" });
  }
  function open(value: Editor | null) {
    setDialogError("");
    setPreview(undefined);
    setShare(undefined);
    setDelivery(undefined);
    setDuplicateReview(undefined);
    setEmailPreview(undefined);
    emailRequestKey.current = "";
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
  function refresh(message: string, kind: "success" | "info" = "success") {
    open(null);
    notify(message, kind);
    setSelected([]);
    void load(filters, rows.meta.page);
  }
  function save(payload: Record<string, unknown>, confirmed = false) {
    void work(async () => {
      if (!guest && !confirmed) {
        const { name, email, phone } = payload;
        const { data: matches } = await organizerRequest<{
          data: GuestMatch[];
        }>(api + "/duplicates", "POST", { name, email, phone });
        if (matches.length) {
          setDuplicateReview({ payload, matches });
          return;
        }
      }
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
  function showShare(row: GuestDto, shareIntent?: "copy" | "whatsapp" | "qr") {
    open({ type: "share", guest: row, shareIntent });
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
  function history(row: GuestDto, type: "history" | "details" = "history") {
    open({ type, guest: row });
    void loadHistory(row, 1);
  }
  async function loadHistory(row: GuestDto, page: number) {
    await work(async () =>
      setDelivery(
        await organizerRequest<Page<Delivery>>(
          api +
            "/" +
            row.id +
            "/email-deliveries?" +
            new URLSearchParams({ page: String(page) }),
        ),
      ),
    );
  }
  function showEmail(row: GuestDto) {
    open({ type: "guestEmail", guest: row });
    void work(async () => setEmailPreview(await loadEmailPreview(row.id)));
  }
  async function loadEmailPreview(id: string) {
    return (
      await organizerRequest<{ data: CampaignPreview }>(
        "/api/v1/email-campaigns/preview",
        "POST",
        guestEmailInput(id),
      )
    ).data;
  }
  function sendGuestEmail(event: FormEvent<HTMLFormElement>, row: GuestDto) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const email = String(fields.get("email") ?? "")
      .trim()
      .toLowerCase();
    const assignedEvent = String(fields.get("eventId") ?? "");
    const confirmedEmail = email || emailPreview?.individual?.recipientEmail;
    emailRequestKey.current ||= crypto.randomUUID();
    void work(async () => {
      if (email || assignedEvent) {
        const { data } = await organizerRequest<{ data: GuestDto }>(
          api + "/" + row.id,
          "PATCH",
          {
            expectedRevision: row.revision,
            ...(email && { email }),
            ...(assignedEvent && {
              invitedEventIds: [
                ...new Set([...row.invitedEventIds, assignedEvent]),
              ],
              confirmEventChange: fields.has("confirmEventChange"),
            }),
          },
        );
        row = data;
        setEditor({ type: "guestEmail", guest: row });
      }
      const draft = row.invitationState === "DRAFT";
      if (draft) {
        await organizerRequest(api + "/" + row.id + "/invitation", "POST");
      }
      const current =
        email || assignedEvent || draft
          ? await loadEmailPreview(row.id)
          : emailPreview;
      setEmailPreview(current);
      const preview = current?.individual;
      if (!preview?.recipientEmail || preview.recipientEmail !== confirmedEmail)
        throw new Error(
          "The recipient address changed. Reopen the invitation to check it before sending.",
        );
      if (
        !current?.eligible &&
        !(emailPreview?.individual?.canResend && preview.canResend)
      ) {
        const reason = Object.keys(current?.reasons ?? {})[0];
        throw new Error(
          invitationEmailReasons[reason] ??
            "Check the invitation status before sending.",
        );
      }
      const {
        recipientEmail,
        invitationGeneration,
        canResend,
        latestDelivery,
      } = preview;
      await queueGuestCampaign(
        {
          ...guestEmailInput(row.id),
          confirmation: {
            recipientEmail,
            invitationGeneration,
            ...(canResend && { resendDeliveryId: latestDelivery?.id }),
          },
        },
        emailRequestKey.current,
      );
      refresh(
        canResend ? "Invitation resend queued." : "Invitation email queued.",
        "info",
      );
    });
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
    <div className="workspace-page">
      <WorkspacePageHeader
        title={invitations ? "Invitations & RSVP" : "Guests"}
        description={
          invitations
            ? "Track invitation access, guest responses, and email delivery."
            : "Each guest group has one invitation and one RSVP."
        }
        actions={
          invitations ? (
            <>
              {tab === "invitations" && (
                <button
                  className={secondary}
                  disabled={!selected.length}
                  onClick={() => open({ type: "issue" })}
                >
                  Issue selected
                </button>
              )}
              <button
                className={primary}
                onClick={() => {
                  if (tab === "responses") {
                    open({ type: "reminders" });
                    return;
                  }
                  const row =
                    selected.length === 1
                      ? rows.data.find(({ id }) => id === selected[0])
                      : undefined;
                  if (!bulkEmailAllowed && row && tab === "invitations")
                    showEmail(row);
                  else open({ type: "email" });
                }}
              >
                {tab === "responses" ? "Send RSVP reminders" : "Send emails"}
              </button>
            </>
          ) : (
            <>
              <button
                className={primary + " max-sm:px-3"}
                onClick={() => open({ type: "create" })}
              >
                <UserPlus size={17} aria-hidden="true" />
                Add guest
              </button>
              <a
                className={secondary + " max-sm:px-3"}
                href={"/api/v1/reports/guests?" + new URLSearchParams(filters)}
                download
              >
                Export CSV
              </a>
              <button
                className={secondary + " max-sm:px-3"}
                onClick={() => open({ type: "import" })}
              >
                Import CSV
              </button>
            </>
          )
        }
      />
      <section
        aria-label="Guest totals"
        className="workspace-totals order-last grid-cols-2 sm:grid-cols-4 xl:order-0"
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
          <div className="workspace-total" key={label}>
            <p className="text-xs text-muted-foreground">{label}</p>
            <p className="text-xl font-semibold tabular-nums">{value}</p>
          </div>
        ))}
      </section>
      {invitations && (
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,6rem),1fr))] gap-1.5 border-b pb-3 sm:flex sm:flex-wrap sm:gap-2">
          {(
            [
              ["invitations", "Invitations"],
              ["responses", "RSVP responses"],
              ["campaigns", "Email campaigns"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              className={
                (tab === id ? primary : secondary) +
                " min-w-0 leading-tight max-sm:px-1.5"
              }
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
          <div className={card + " space-y-3"}>
            <form
              className="flex flex-wrap items-center gap-2"
              onSubmit={search}
            >
              <label className="min-w-[min(100%,7rem)] flex-1">
                <span className="sr-only">Search guests</span>
                <input
                  type="search"
                  {...filterField("q")}
                  ref={searchInput}
                  className="field-control w-full rounded-md border bg-card px-3"
                  placeholder="Search guests"
                  maxLength={100}
                />
              </label>
              <button
                className={secondary + " max-sm:size-11 max-sm:px-0"}
                aria-label="Search"
                disabled={loading}
              >
                <Search size={17} aria-hidden="true" />
                <span className="hidden sm:inline">Search</span>
              </button>
              <button
                type="button"
                className={
                  secondary +
                  " max-sm:px-2.5" +
                  (showFilters ? " bg-primary-tint" : "")
                }
                aria-expanded={showFilters}
                aria-controls="guest-advanced-filters"
                onClick={() => setShowFilters(!showFilters)}
              >
                <SlidersHorizontal size={16} aria-hidden="true" />
                Filters{extraFilterCount > 0 && " (" + extraFilterCount + ")"}
              </button>
            </form>
            <form
              id="guest-advanced-filters"
              onSubmit={(event) => {
                event.preventDefault();
                applyQuery(filterDraft);
              }}
              className={
                showFilters
                  ? "flex flex-wrap items-end gap-3 border-t pt-3"
                  : "hidden"
              }
            >
              <label className="block min-w-0 max-w-full text-sm font-semibold">
                Category
                <input
                  {...filterField("category")}
                  className={accountInputClass}
                  maxLength={80}
                />
              </label>
              <label className="grid max-w-full gap-1 text-sm font-semibold">
                Family side
                <select className={selectClass} {...filterField("familySide")}>
                  <option value="">All sides</option>
                  {options(familySides)}
                </select>
              </label>
              <label className="grid max-w-full gap-1 text-sm font-semibold">
                Event
                <select className={selectClass} {...filterField("eventId")}>
                  <option value="">All events</option>
                  {events.map((row) => (
                    <option key={row.id} value={row.id}>
                      {row.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="grid max-w-full gap-1 text-sm font-semibold">
                Invitation status
                <select
                  className={selectClass}
                  {...filterField("invitationState")}
                >
                  <option value="">All invitations</option>
                  {options(invitationStates)}
                </select>
              </label>
              <label className="grid max-w-full gap-1 text-sm font-semibold">
                RSVP status
                <select className={selectClass} {...filterField("rsvpStatus")}>
                  <option value="">All responses</option>
                  {options(rsvpStatuses)}
                </select>
              </label>
              <button type="submit" className={secondary} disabled={loading}>
                Apply filters
              </button>
            </form>
            {appliedFilters.length > 0 && (
              <div
                className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm"
                role="group"
                aria-label="Active filters"
              >
                {appliedFilters.map(([key, value]) => (
                  <span
                    key={key}
                    className="max-w-full rounded-md bg-primary-tint px-2 py-1 text-primary wrap-anywhere"
                  >
                    {filterLabels[key]}:{" "}
                    {key === "eventId"
                      ? (events.find((event) => event.id === value)?.name ??
                        "Selected event")
                      : key === "q" || key === "category"
                        ? value
                        : titleCase(value)}
                  </span>
                ))}
                <button
                  type="button"
                  className="min-h-11 rounded-md px-2 font-semibold text-primary underline underline-offset-2"
                  onClick={() => {
                    setFilterDraft({});
                    applyQuery({});
                    searchInput.current?.focus();
                  }}
                >
                  Clear filters
                </button>
              </div>
            )}
          </div>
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
            <section
              className="workspace-panel"
              aria-label={invitations ? "Invitation recipients" : "Guest list"}
            >
              {invitations && (
                <label className="flex min-h-11 items-center gap-2 border-b bg-background/50 px-(--workspace-inset) py-2 text-sm">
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
                    className="grid grid-cols-[minmax(0,1fr)] items-center gap-x-3 gap-y-2 px-3 py-3 sm:px-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,1.5fr)_minmax(0,1fr)_auto]"
                    key={row.id}
                  >
                    <div className="flex min-w-0 items-start gap-3">
                      {invitations && (
                        <input
                          type="checkbox"
                          aria-label={
                            "Select " +
                            row.name +
                            (guestDescription(row)
                              ? ", " + guestDescription(row)
                              : "")
                          }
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
                        <button
                          type="button"
                          aria-describedby={"guest-contact-" + row.id}
                          className="inline-flex min-h-8 items-center break-words text-left font-semibold text-primary underline-offset-2 hover:underline"
                          onClick={() => history(row, "details")}
                        >
                          {row.name}
                        </button>
                        <p
                          id={"guest-contact-" + row.id}
                          className="text-sm text-muted-foreground wrap-anywhere"
                        >
                          {guestDescription(row) || "No contact details"}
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
                        Link{" "}
                        {row.invitationState === "ISSUED" &&
                        !row.hasActiveInvitation
                          ? "unavailable"
                          : titleCase(row.invitationState)}
                      </span>
                      <span className="rounded-full bg-secondary px-2 py-1">
                        RSVP {titleCase(row.rsvp.status)}
                      </span>
                      <span className="rounded-full bg-secondary px-2 py-1">
                        Email{" "}
                        {row.latestInvitationEmail
                          ? emailDeliveryLabels[row.latestInvitationEmail]
                          : "not sent"}
                      </span>
                    </div>
                    <div className="flex min-w-0 items-center justify-between gap-2 border-t pt-2 xl:justify-end xl:border-0 xl:pt-0 [&>button]:min-w-0 [&>button]:wrap-anywhere">
                      {invitations && tab === "responses" ? (
                        <button
                          type="button"
                          className={secondary}
                          onClick={() => open({ type: "override", guest: row })}
                        >
                          Record RSVP
                        </button>
                      ) : (
                        <button
                          type="button"
                          className={secondary}
                          onClick={() => showEmail(row)}
                        >
                          Send invitation
                        </button>
                      )}
                      <GuestRowMenu
                        row={row}
                        responses={tab === "responses"}
                        choose={(action) => {
                          if (action === "preview") showPreview(row);
                          else if (
                            action === "copy" ||
                            action === "whatsapp" ||
                            action === "qr"
                          )
                            showShare(row, action);
                          else if (action === "history") history(row);
                          else open({ type: action, guest: row });
                        }}
                      />
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          ) : (
            <p className="workspace-empty text-sm">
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
          wide={editor.type === "import"}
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
              changed={() => setDuplicateReview(undefined)}
              close={() => open(null)}
            />
          )}
          {editor.type === "import" && (
            <ImportGuests done={() => refresh("Guest list updated.")} />
          )}
          {editor.type === "create" && duplicateReview && (
            <section
              className="mt-4 space-y-3 rounded-md border bg-secondary p-4"
              aria-label="Possible duplicate guests"
            >
              <p role="status" className="font-semibold">
                Check these possible matches
              </p>
              <p className="text-sm">
                You can add a separate guest even if they share a name or
                contact information.
              </p>
              <ul className="divide-y">
                {duplicateReview.matches.map((match) => (
                  <li
                    key={match.id}
                    className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm"
                  >
                    <div className="min-w-0 break-words">
                      <p className="font-medium">{match.name}</p>
                      <p>{guestDescription(match)}</p>
                      <p className="text-muted-foreground">
                        Matches {match.matchedBy.join(", ")}
                      </p>
                    </div>
                    <button
                      type="button"
                      className={secondary}
                      disabled={pending}
                      onClick={() =>
                        void work(async () => {
                          const { data } = await organizerRequest<{
                            data: GuestDto;
                          }>(api + "/" + match.id);
                          history(data, "details");
                        })
                      }
                    >
                      Review existing guest
                    </button>
                  </li>
                ))}
              </ul>
              <button
                type="button"
                className={primary}
                disabled={pending}
                onClick={() => save(duplicateReview.payload, true)}
              >
                Add anyway
              </button>
            </section>
          )}
          {(editor.type === "email" ||
            editor.type === "reminders" ||
            editor.type === "reminder") && (
            <GuestCampaignForm
              ids={editor.type === "reminder" ? [editor.guest.id] : selected}
              bulkEmailAllowed={bulkEmailAllowed}
              fixedType={editor.type === "email" ? undefined : "RSVP_REMINDER"}
              single={editor.type === "reminder"}
              created={() => {
                open(null);
                setTab("campaigns");
                notify("Campaign queued.", "info");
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
              <dl className="grid gap-2 text-sm sm:grid-cols-2">
                <div>
                  <dt className="font-semibold">Invitation link</dt>
                  <dd>
                    {guest.invitationState === "ISSUED" &&
                    !guest.hasActiveInvitation
                      ? "Unavailable"
                      : titleCase(guest.invitationState)}
                  </dd>
                </div>
                <div>
                  <dt className="font-semibold">RSVP</dt>
                  <dd>
                    {titleCase(guest.rsvp.status)} · {guest.confirmedAttendees}{" "}
                    confirmed
                  </dd>
                  {guest.rsvp.status === "ACCEPTED" && (
                    <dd>
                      {guest.rsvp.additionalGuests} additional guests reported
                    </dd>
                  )}
                </div>
                <div>
                  <dt className="font-semibold">Assigned events</dt>
                  <dd>
                    {events
                      .filter((event) =>
                        guest.invitedEventIds.includes(event.id),
                      )
                      .map((event) => event.name)
                      .join(", ") || "None"}
                  </dd>
                </div>
                <div>
                  <dt className="font-semibold">Additional guest allowance</dt>
                  <dd>{guest.maxAdditionalGuests}</dd>
                </div>
                {guest.rsvp.respondedAt && (
                  <div>
                    <dt className="font-semibold">Responded</dt>
                    <dd>
                      {new Date(guest.rsvp.respondedAt).toLocaleDateString(
                        "en-IN",
                      )}
                    </dd>
                  </div>
                )}
                {guest.rsvp.message && (
                  <div>
                    <dt className="font-semibold">Guest’s RSVP message</dt>
                    <dd className="break-words whitespace-pre-wrap">
                      {guest.rsvp.message}
                    </dd>
                  </div>
                )}
                {guest.remindersOptedOut && (
                  <div>
                    <dt className="font-semibold">Email reminders</dt>
                    <dd>Opted out</dd>
                  </div>
                )}
              </dl>
              {guest.invitationMessage && (
                <div className="text-sm">
                  <p className="font-semibold">Personal invitation message</p>
                  <p className="break-words whitespace-pre-wrap">
                    {guest.invitationMessage}
                  </p>
                </div>
              )}
              {guest.notes && (
                <div className="text-sm">
                  <p className="font-semibold">Private notes</p>
                  <p className="break-words whitespace-pre-wrap">
                    {guest.notes}
                  </p>
                </div>
              )}
              <section
                className="rounded-md border p-3"
                aria-label="Email history"
              >
                <h4 className="mb-2 text-sm font-semibold">Email history</h4>
                <DeliveryHistory
                  delivery={delivery}
                  pending={pending}
                  browse={(page) => void loadHistory(guest, page)}
                />
              </section>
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
                <button className={secondary} onClick={() => showEmail(guest)}>
                  Send invitation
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
          {editor.type === "guestEmail" && guest && (
            <div className="space-y-4">
              <h3 className="break-words font-editorial text-2xl">
                {guest.name}
              </h3>
              <p className="text-sm">RSVP {titleCase(guest.rsvp.status)}</p>
              {(guest.phone ||
                guest.category ||
                guest.familySide !== "UNSPECIFIED") && (
                <p className="break-words text-sm text-muted-foreground">
                  {guestDescription({ ...guest, email: undefined })}
                </p>
              )}
              {pending && (
                <p role="status">
                  {emailPreview
                    ? "Queueing invitation…"
                    : "Checking email status…"}
                </p>
              )}
              {emailPreview?.individual && (
                <form
                  className="space-y-3 rounded-md border p-4"
                  onSubmit={(event) => sendGuestEmail(event, guest)}
                >
                  {emailPreview.individual.recipientEmail && (
                    <p className="break-words text-sm">
                      To{" "}
                      <strong>{emailPreview.individual.recipientEmail}</strong>
                    </p>
                  )}
                  {emailPreview.individual.latestDelivery && (
                    <p className="text-sm">
                      Latest invitation email ·{" "}
                      {
                        emailDeliveryLabels[
                          emailPreview.individual.latestDelivery.status
                        ]
                      }
                    </p>
                  )}
                  {needsEmail && guest.invitationState !== "REVOKED" && (
                    <label className="block text-sm font-semibold">
                      Guest email address
                      <input
                        name="email"
                        type="email"
                        maxLength={254}
                        required
                        disabled={pending}
                        className={accountInputClass}
                      />
                    </label>
                  )}
                  {needsEvent &&
                    guest.invitationState !== "REVOKED" &&
                    (invitationEvents.length ? (
                      <>
                        <label className="block text-sm font-semibold">
                          Event to include
                          <select
                            name="eventId"
                            defaultValue=""
                            required
                            disabled={pending}
                            className={accountInputClass}
                          >
                            <option value="" disabled>
                              Choose an event
                            </option>
                            {invitationEvents.map((event) => (
                              <option key={event.id} value={event.id}>
                                {event.name}
                              </option>
                            ))}
                          </select>
                        </label>
                        {guest.rsvp.status === "ACCEPTED" && (
                          <label className="flex items-center gap-2 text-sm">
                            <input
                              type="checkbox"
                              name="confirmEventChange"
                              required
                            />
                            Confirm adding this event to the accepted RSVP
                          </label>
                        )}
                      </>
                    ) : (
                      <p className="text-sm">
                        Schedule a guest-visible event before sending an
                        invitation.{" "}
                        <Link
                          href="/events"
                          className="font-semibold text-primary underline"
                        >
                          Go to Events
                        </Link>
                      </p>
                    ))}
                  {emailPreview.individual.canResend ? (
                    <p className="text-sm">
                      Send another copy using the current invitation link. The
                      guest’s RSVP stays the same.
                    </p>
                  ) : (
                    Object.keys(emailPreview.reasons)
                      .filter(
                        (reason) =>
                          reason !== "EMAIL_REQUIRED" &&
                          reason !== "EVENT_UNAVAILABLE" &&
                          reason !== "INVITATION_UNAVAILABLE",
                      )
                      .map((reason) => (
                        <p className="text-sm" key={reason}>
                          {invitationEmailReasons[reason] ?? titleCase(reason)}
                        </p>
                      ))
                  )}
                  {guest.invitationState === "REVOKED" ||
                  (guest.invitationState === "ISSUED" &&
                    emailPreview.reasons.INVITATION_UNAVAILABLE) ? (
                    <button
                      type="button"
                      className={secondary}
                      disabled={pending}
                      onClick={() => open({ type: "rotate", guest })}
                    >
                      Replace invitation link
                    </button>
                  ) : (
                    (emailPreview.eligible > 0 ||
                      emailPreview.individual.canResend ||
                      (needsEmail && !needsEvent) ||
                      (needsEvent && invitationEvents.length > 0) ||
                      (guest.invitationState === "DRAFT" &&
                        emailPreview.reasons.INVITATION_UNAVAILABLE)) && (
                      <button
                        type="submit"
                        className={primary}
                        disabled={pending}
                      >
                        {emailPreview.individual.canResend
                          ? "Resend invitation"
                          : "Send invitation"}
                      </button>
                    )
                  )}
                </form>
              )}
              <div className="flex flex-wrap gap-2">
                {(!emailPreview || emailPreview.reasons.EMAIL_IN_PROGRESS) && (
                  <button
                    className={secondary}
                    disabled={pending}
                    onClick={() => showEmail(guest)}
                  >
                    Refresh email status
                  </button>
                )}
                <button
                  className={secondary}
                  disabled={pending}
                  onClick={() => history(guest)}
                >
                  Email history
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
              <Notifications id="guest-share" />
              <p>
                Anyone with this link can view the invitation and respond on
                behalf of this guest or family. Share it privately.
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
                  {(!editor.shareIntent || editor.shareIntent === "qr") && (
                    <Image
                      src={share.qr}
                      width={256}
                      height={256}
                      unoptimized
                      alt="Personal invitation QR code"
                      className="max-w-full rounded-md border"
                    />
                  )}
                  <div className="flex flex-wrap gap-2">
                    <button
                      className={
                        editor.shareIntent === "whatsapp" ? secondary : primary
                      }
                      onClick={() =>
                        void work(async () => {
                          await navigator.clipboard.writeText(share.url);
                          notify(
                            "Invitation link copied.",
                            "success",
                            "guest-share",
                          );
                        })
                      }
                    >
                      Copy link
                    </button>
                    <a
                      className={
                        editor.shareIntent === "whatsapp" ? primary : secondary
                      }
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
          {editor.type === "history" && guest && (
            <DeliveryHistory
              delivery={delivery}
              pending={pending}
              browse={(page) => void loadHistory(guest, page)}
            />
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
