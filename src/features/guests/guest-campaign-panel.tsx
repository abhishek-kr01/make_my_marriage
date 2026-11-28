"use client";
import { useEffect, useRef, useState } from "react";
import { accountInputClass } from "@/features/auth/auth-fields";
import {
  organizerRequest,
  primary,
  secondary,
} from "@/features/organizers/organizer-client";
import type { Page } from "@/shared/contracts/organizers";
import type {
  CampaignDto,
  CampaignType,
  DeliveryState,
} from "@/shared/contracts/guest-mail";
import { titleCase } from "@/features/planning/planning-display";

const base = "/api/v1/email-campaigns";
type Preview = {
  selected: number;
  eligible: number;
  draftGuestIds: string[];
  skipped: number;
  reasons: Record<string, number>;
  bulkAllowed: boolean;
};
type Delivery = {
  id: string;
  recipientEmail: string;
  status: DeliveryState;
  failureCode?: string;
};

export function GuestCampaignForm({
  ids,
  created,
}: {
  ids: string[];
  created: () => void;
}) {
  const [type, setType] = useState<CampaignType>("GUEST_INVITATION");
  const [all, setAll] = useState(false);
  const [preview, setPreview] = useState<Preview>();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [issueNotice, setIssueNotice] = useState("");
  const key = useRef("");
  const input = {
    type,
    selection: all
      ? { mode: "ALL_ELIGIBLE" }
      : { mode: "SELECTED", guestIds: ids },
  };
  function reset() {
    setPreview(undefined);
    setError("");
    setIssueNotice("");
    key.current = "";
  }
  async function loadPreview() {
    return (
      await organizerRequest<{ data: Preview }>(
        base + "/preview",
        "POST",
        input,
      )
    ).data;
  }
  async function check() {
    setPending(true);
    setError("");
    try {
      setIssueNotice("");
      setPreview(await loadPreview());
    } catch (problem) {
      setError(
        problem instanceof Error
          ? problem.message
          : "Unable to preview the campaign.",
      );
    } finally {
      setPending(false);
    }
  }
  async function issueDrafts(ids: string[]) {
    setPending(true);
    setError("");
    let issued = 0;
    try {
      for (let offset = 0; offset < ids.length; offset += 100) {
        const { data } = await organizerRequest<{
          data: { items: { status: "ISSUED" | "SKIPPED" }[] };
        }>("/api/v1/invitations/issue-batch", "POST", {
          guestIds: ids.slice(offset, offset + 100),
        });
        issued += data.items.filter((item) => item.status === "ISSUED").length;
      }
      setIssueNotice(
        `${issued} links ready · ${ids.length - issued} skipped during issuance`,
      );
      setPreview(await loadPreview());
    } catch (problem) {
      setPreview(undefined);
      setError(
        problem instanceof Error
          ? problem.message
          : "Unable to issue invitations.",
      );
      setIssueNotice(
        "Some links may already have been issued. Preview recipients again to continue.",
      );
    } finally {
      setPending(false);
    }
  }
  async function send() {
    setPending(true);
    setError("");
    key.current ||= crypto.randomUUID();
    try {
      const result = await fetch(base, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": key.current,
        },
        body: JSON.stringify(input),
        signal: AbortSignal.timeout(20_000),
      });
      const payload = await result.json();
      if (!result.ok)
        throw new Error(
          payload.error?.message ?? "The campaign could not be queued.",
        );
      created();
    } catch (problem) {
      setError(
        problem instanceof Error
          ? problem.message
          : "Unable to queue the campaign.",
      );
    } finally {
      setPending(false);
    }
  }
  return (
    <div className="space-y-4">
      <label className="block text-sm font-semibold">
        Email type
        <select
          className={accountInputClass}
          disabled={pending}
          value={type}
          onChange={(event) => {
            setType(event.target.value as CampaignType);
            reset();
          }}
        >
          <option value="GUEST_INVITATION">Invitation email</option>
          <option value="RSVP_REMINDER">RSVP reminder</option>
        </select>
      </label>
      <label className="flex min-h-11 items-center gap-2 text-sm">
        <input
          type="checkbox"
          disabled={pending}
          checked={all}
          onChange={(event) => {
            setAll(event.target.checked);
            reset();
          }}
        />
        All eligible groups
      </label>
      {!all && <p className="text-sm">{ids.length} selected guest groups</p>}
      <button
        className={secondary}
        disabled={pending || (!all && !ids.length)}
        onClick={() => void check()}
      >
        Preview recipients
      </button>
      {issueNotice && (
        <p role="status" className="text-sm">
          {issueNotice}
        </p>
      )}
      {preview && (
        <div className="space-y-2 rounded-md border p-4 text-sm">
          <p>
            {preview.selected} groups · {preview.eligible} ready to send ·{" "}
            {preview.skipped} skipped
          </p>
          {Object.entries(preview.reasons).map(([reason, count]) => (
            <p key={reason}>
              {titleCase(reason)} · {count}
            </p>
          ))}
          {!preview.bulkAllowed && (all || ids.length > 1) && (
            <p>
              Bulk email requires platform approval. Select one guest group.
            </p>
          )}
          {preview.draftGuestIds.length > 0 && (
            <div className="space-y-2">
              <p>
                {preview.draftGuestIds.length} eligible drafts need invitation
                links before sending.
              </p>
              <button
                className={secondary}
                disabled={pending}
                onClick={() => void issueDrafts(preview.draftGuestIds)}
              >
                Confirm and issue draft links
              </button>
            </div>
          )}
          <p className="text-muted-foreground">
            Sending is subject to daily limits. Recipient eligibility is checked
            again when the campaign starts.
          </p>
          <button
            className={primary}
            disabled={
              pending ||
              preview.draftGuestIds.length > 0 ||
              !preview.eligible ||
              (!preview.bulkAllowed && (all || ids.length > 1))
            }
            onClick={() => void send()}
          >
            {all ? "Confirm send all" : "Queue campaign"}
          </button>
        </div>
      )}
      {pending && <p role="status">Processing…</p>}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

export function GuestCampaignPanel() {
  const [rows, setRows] = useState<CampaignDto[]>();
  const [active, setActive] = useState<string>();
  const [records, setRecords] = useState<Delivery[]>();
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let mounted = true;
    async function refresh() {
      if (document.visibilityState === "hidden") return;
      try {
        const [campaigns, detail] = await Promise.all([
          organizerRequest<Page<CampaignDto>>(base + "?page=" + page),
          active
            ? Promise.all([
                organizerRequest<{ data: CampaignDto }>(base + "/" + active),
                organizerRequest<Page<Delivery>>(
                  base + "/" + active + "/deliveries?limit=100",
                ),
              ])
            : null,
        ]);
        if (!mounted) return;
        const detailRow = detail?.[0].data;
        setRows(
          detailRow && !campaigns.data.some((row) => row.id === detailRow.id)
            ? [detailRow, ...campaigns.data]
            : campaigns.data,
        );
        setTotalPages(campaigns.meta.totalPages);
        setRecords(detail?.[1].data);
        setError("");
      } catch (problem) {
        if (mounted)
          setError(
            problem instanceof Error
              ? problem.message
              : "Unable to load campaigns.",
          );
      }
    }
    void refresh();
    const timer = window.setInterval(refresh, 6000);
    return () => {
      mounted = false;
      window.clearInterval(timer);
    };
  }, [active, page, version]);
  const current = rows?.find((row) => row.id === active);
  async function change(action: "continue" | "retry" | "cancel") {
    if (!active) return;
    setError("");
    setPending(true);
    try {
      await organizerRequest(
        base + "/" + active + "/" + action,
        "POST",
        action === "retry" ? {} : undefined,
      );
      setVersion((value) => value + 1);
      setConfirm(false);
    } catch (problem) {
      setError(
        problem instanceof Error
          ? problem.message
          : "Unable to update campaign.",
      );
    } finally {
      setPending(false);
    }
  }
  return (
    <div className="space-y-4">
      {error && (
        <div className="space-y-2">
          <p role="alert" className="text-destructive">
            {error}
          </p>
          <button
            className={secondary}
            onClick={() => setVersion((value) => value + 1)}
          >
            Retry loading campaigns
          </button>
        </div>
      )}
      {!rows && !error && <p role="status">Loading campaigns…</p>}
      {rows?.length === 0 && (
        <p className="rounded-lg border bg-card p-4">No email campaigns yet.</p>
      )}
      <ul className="divide-y rounded-lg border bg-card">
        {rows?.map((row) => (
          <li
            key={row.id}
            className="flex flex-wrap items-center justify-between gap-2 p-4"
          >
            <div>
              <p className="font-semibold">{titleCase(row.type)}</p>
              <p className="text-sm text-muted-foreground">
                {titleCase(row.status)} · {row.expectedDeliveryCount} groups
              </p>
            </div>
            <button
              className={secondary}
              aria-pressed={row.id === active}
              onClick={() => {
                setActive(row.id);
                setRecords(undefined);
                setConfirm(false);
              }}
            >
              View campaign
            </button>
          </li>
        ))}
      </ul>
      {totalPages > 1 && (
        <div className="flex items-center gap-2">
          <button
            className={secondary}
            disabled={page <= 1}
            onClick={() => setPage(page - 1)}
          >
            Previous
          </button>
          <span>
            Page {page} of {totalPages}
          </span>
          <button
            className={secondary}
            disabled={page >= totalPages}
            onClick={() => setPage(page + 1)}
          >
            Next
          </button>
        </div>
      )}
      {current && (
        <section className="space-y-4 rounded-xl border bg-card p-4">
          <h2 className="font-editorial text-2xl">
            {titleCase(current.type)} · {titleCase(current.status)}
          </h2>
          <ul className="grid grid-cols-2 gap-2 text-sm md:grid-cols-4">
            {Object.entries(current.counts).map(([status, count]) => (
              <li key={status} className="rounded-md border p-2">
                {titleCase(status)} · {count}
              </li>
            ))}
          </ul>
          {current.nextAttemptAt && (
            <p className="text-sm text-muted-foreground">
              Next attempt · {new Date(current.nextAttemptAt).toLocaleString()}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            {["BUILDING", "READY", "RUNNING"].includes(current.status) && (
              <>
                <button
                  className={secondary}
                  disabled={pending}
                  onClick={() => void change("continue")}
                >
                  Continue processing
                </button>
                <button
                  className={secondary}
                  disabled={pending}
                  onClick={() => setConfirm(!confirm)}
                >
                  Cancel unsent
                </button>
              </>
            )}
            {!!current.counts.FAILED && current.status !== "CANCELLED" && (
              <button
                className={secondary}
                disabled={pending}
                onClick={() => void change("retry")}
              >
                Retry eligible failures
              </button>
            )}
          </div>
          {confirm && (
            <div className="space-y-2">
              <p>
                Cancel email that has not been sent? Messages the provider
                already accepted may still arrive.
              </p>
              <button
                className={primary}
                disabled={pending}
                onClick={() => void change("cancel")}
              >
                Confirm cancellation
              </button>
            </div>
          )}
          <h3 className="font-semibold">Delivery history</h3>
          {!records && <p role="status">Loading delivery history…</p>}
          {records && (
            <ul className="divide-y">
              {records.map((row) => (
                <li
                  key={row.id}
                  className="grid gap-1 py-2 text-sm sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]"
                >
                  <span className="break-all">
                    {row.recipientEmail || "Email unavailable"}
                  </span>
                  <span>
                    {titleCase(row.status)}
                    {row.failureCode && " · " + titleCase(row.failureCode)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
