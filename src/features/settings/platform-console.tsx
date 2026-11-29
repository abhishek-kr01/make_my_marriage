"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { GuestDialog } from "@/features/guests/guest-dialog";
import { mediaRequest } from "@/features/media/media-client";
import { primary, secondary } from "@/features/organizers/organizer-client";
import {
  platformLimitCaps,
  type PlatformAbuseReport,
  type PlatformAccount,
  type PlatformUsage,
  type PlatformWedding,
} from "@/shared/contracts/platform";
import type { Page } from "@/shared/contracts/organizers";

const root = "/api/v1/platform";
const field = "field-control mt-1 block w-full rounded-md border bg-card px-3";
const views = {
  accounts: { label: "Accounts", states: ["ACTIVE", "SUSPENDED", "DELETING"] },
  weddings: { label: "Weddings", states: ["ACTIVE", "SUSPENDED", "DELETING"] },
  "abuse-reports": {
    label: "Abuse reports",
    states: ["OPEN", "RESOLVED", "DISMISSED"],
  },
} as const;
type View = keyof typeof views;
type Row = PlatformAccount | PlatformWedding | PlatformAbuseReport;
type Action =
  | {
      kind: "suspension";
      scope: "accounts" | "weddings";
      row: PlatformAccount | PlatformWedding;
      suspend: boolean;
    }
  | { kind: "limits"; row: PlatformWedding }
  | { kind: "report"; row: PlatformAbuseReport };

export function OperatorUnlock() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function unlock(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await mediaRequest(root + "/session", "POST", {
        currentPassword: new FormData(event.currentTarget).get("password"),
      });
      router.refresh();
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : "Unable to start an operator session.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <form
      className="workspace-card mx-auto max-w-md space-y-4"
      onSubmit={unlock}
    >
      <h1 className="page-title">Platform access</h1>
      <p className="text-sm text-muted-foreground">
        Confirm your password to start a temporary operator session.
      </p>
      <label className="block text-sm font-medium">
        Current password
        <input
          type="password"
          name="password"
          required
          autoComplete="current-password"
          className={field}
        />
      </label>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <button className={primary} disabled={busy}>
        {busy ? "Verifying…" : "Open operator console"}
      </button>
    </form>
  );
}

export function PlatformConsole({
  initialUsage,
}: {
  initialUsage: PlatformUsage;
}) {
  const router = useRouter();
  const [view, setView] = useState<View>("accounts");
  const [filter, setFilter] = useState("");
  const [page, setPage] = useState(1);
  const [version, setVersion] = useState(0);
  const [listing, setListing] = useState<Page<Row>>();
  const [usage, setUsage] = useState(initialUsage);
  const [action, setAction] = useState<Action>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let active = true;
    const query = new URLSearchParams({ page: String(page) });
    if (filter) query.set(view === "weddings" ? "lifecycle" : "status", filter);
    void mediaRequest<Page<Row>>(root + "/" + view + "?" + query).then(
      (rows) => {
        if (active) setListing(rows);
      },
      (failure: unknown) => {
        if (active)
          setError(
            failure instanceof Error
              ? failure.message
              : "Unable to load records.",
          );
      },
    );
    return () => {
      active = false;
    };
  }, [view, filter, page, version]);
  async function run(work: () => Promise<void>) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await work();
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : "This action could not be completed.",
      );
    } finally {
      setBusy(false);
    }
  }
  function switchView(value: View) {
    if (value === view) return;
    setView(value);
    setListing(undefined);
    setError("");
    setNotice("");
    setFilter("");
    setPage(1);
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!action) return;
    const form = new FormData(event.currentTarget);
    void run(async () => {
      if (action.kind === "suspension") {
        await mediaRequest(
          root +
            "/" +
            action.scope +
            "/" +
            action.row.id +
            (action.suspend ? "/suspend" : "/restore"),
          "POST",
          {
            currentPassword: form.get("password"),
            ...(action.suspend && { reasonCode: form.get("reason") }),
          },
        );
      } else if (action.kind === "limits") {
        const input = Object.fromEntries(
          Object.keys(platformLimitCaps).map((name) => [
            name,
            Number(form.get(name)),
          ]),
        );
        const retention = String(form.get("retentionUntil") ?? "");
        await mediaRequest(
          root + "/weddings/" + action.row.id + "/limits",
          "PATCH",
          {
            ...input,
            bulkEmailEnabled: form.has("bulkEmailEnabled"),
            ...(retention !==
              String(action.row.retentionUntil ?? "").slice(0, 16) && {
              retentionUntil: retention
                ? new Date(retention + ":00Z").toISOString()
                : null,
            }),
          },
        );
      } else {
        await mediaRequest(root + "/abuse-reports/" + action.row.id, "PATCH", {
          status: form.get("status"),
          resolutionCode: form.get("code"),
        });
      }
      setAction(undefined);
      setVersion((value) => value + 1);
      setNotice("Change saved.");
    });
  }
  function reloadUsage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const query = new URLSearchParams();
    for (const key of ["from", "to"]) {
      const value = String(values.get(key) ?? "");
      if (value) query.set(key, value);
    }
    void run(async () => {
      setUsage(
        (await mediaRequest<{ data: PlatformUsage }>(root + "/usage?" + query))
          .data,
      );
    });
  }
  const title =
    action?.kind === "limits"
      ? "Wedding limits"
      : action?.kind === "report"
        ? "Abuse report"
        : action?.suspend
          ? "Confirm suspension"
          : "Confirm restoration";
  return (
    <div className="workspace-page">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="page-title workspace-title">Platform operations</h1>
          <p className="text-muted-foreground">
            Review usage, access restrictions, and abuse reports.
          </p>
        </div>
        <button
          type="button"
          className={secondary}
          disabled={busy}
          onClick={() =>
            void run(async () => {
              await mediaRequest(root + "/session", "DELETE");
              router.refresh();
            })
          }
        >
          End operator session
        </button>
      </header>
      {!action && error && (
        <p role="alert" className="workspace-card text-sm text-destructive">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="workspace-card text-sm">
          {notice}
        </p>
      )}
      <section className="workspace-card space-y-4">
        <h2 className="card-title">Operational usage</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            [
              "Current stored media (MB)",
              Math.round(usage.mediaBytes / 1_000_000),
            ],
            ["Email accepted", usage.emailAccepted],
            ["Recorded Places attempts", usage.vendorSearches],
            ["Failed or uncertain jobs", usage.jobFailures],
          ].map(([label, value]) => (
            <div key={label} className="rounded-md border p-3">
              <p className="text-sm text-muted-foreground">{label}</p>
              <p className="text-2xl font-semibold tabular-nums">{value}</p>
            </div>
          ))}
        </div>
        <p className="text-sm text-muted-foreground">
          Counts use retained records for the UTC period. Storage shows current
          usage.
        </p>
        <form onSubmit={reloadUsage} className="flex flex-wrap items-end gap-3">
          <label className="text-sm">
            From (UTC)
            <input type="date" name="from" className={field} />
          </label>
          <label className="text-sm">
            To (UTC)
            <input type="date" name="to" className={field} />
          </label>
          <button className={secondary} disabled={busy}>
            Load usage
          </button>
        </form>
      </section>
      <section className="workspace-card space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <nav aria-label="Platform data" className="flex flex-wrap gap-2">
            {(Object.keys(views) as View[]).map((key) => (
              <button
                type="button"
                key={key}
                aria-pressed={view === key}
                className={view === key ? primary : secondary}
                onClick={() => switchView(key)}
              >
                {views[key].label}
              </button>
            ))}
          </nav>
          <label className="text-sm">
            Status
            <select
              value={filter}
              className={field}
              onChange={(event) => {
                setFilter(event.target.value);
                setPage(1);
                setListing(undefined);
                setError("");
              }}
            >
              <option value="">All statuses</option>
              {views[view].states.map((state) => (
                <option key={state}>{state}</option>
              ))}
            </select>
          </label>
        </div>
        {!listing && !error && (
          <p role="status" className="text-sm">
            Loading records…
          </p>
        )}
        {listing && !listing.data.length && (
          <p className="text-sm text-muted-foreground">
            No records match this view.
          </p>
        )}
        <ul className="divide-y">
          {listing?.data.map((row) => (
            <li
              key={row.id}
              className="flex flex-wrap items-center justify-between gap-2 py-3"
            >
              <div className="min-w-0 wrap-anywhere">
                <p className="font-medium">
                  {"email" in row
                    ? row.email
                    : "category" in row
                      ? row.category
                      : "Wedding " + row.id}
                </p>
                <p className="text-sm text-muted-foreground">
                  {"lifecycle" in row ? row.lifecycle + " · " : ""}
                  {row.status} · {row.createdAt.slice(0, 10)}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {"lifecycle" in row && row.lifecycle !== "DELETING" && (
                  <button
                    className={secondary}
                    type="button"
                    onClick={() => {
                      setError("");
                      setAction({ kind: "limits", row });
                    }}
                  >
                    Edit limits
                  </button>
                )}
                {"category" in row ? (
                  <button
                    className={secondary}
                    type="button"
                    onClick={() => {
                      setError("");
                      setAction({ kind: "report", row });
                    }}
                  >
                    View report
                  </button>
                ) : (
                  ("lifecycle" in row ? row.lifecycle : row.status) !==
                    "DELETING" && (
                    <button
                      className={secondary}
                      type="button"
                      onClick={() => {
                        setError("");
                        setAction({
                          kind: "suspension",
                          scope: "email" in row ? "accounts" : "weddings",
                          row,
                          suspend:
                            ("lifecycle" in row
                              ? row.lifecycle
                              : row.status) === "ACTIVE",
                        });
                      }}
                    >
                      {("lifecycle" in row ? row.lifecycle : row.status) ===
                      "ACTIVE"
                        ? "Suspend"
                        : "Restore"}
                    </button>
                  )
                )}
              </div>
            </li>
          ))}
        </ul>
        {(listing?.meta.totalPages ?? 0) > 1 && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              className={secondary}
              disabled={page <= 1}
              onClick={() => {
                setListing(undefined);
                setPage(page - 1);
              }}
            >
              Previous
            </button>
            <span className="text-sm">Page {page}</span>
            <button
              type="button"
              className={secondary}
              disabled={page >= listing!.meta.totalPages}
              onClick={() => {
                setListing(undefined);
                setPage(page + 1);
              }}
            >
              Next
            </button>
          </div>
        )}
      </section>
      {action && (
        <GuestDialog
          title={title}
          close={() => {
            setAction(undefined);
            setError("");
          }}
          pending={busy}
          wide={action.kind === "limits"}
        >
          <form className="space-y-4" onSubmit={submit}>
            {action.kind === "suspension" && (
              <>
                <p className="text-sm">
                  {action.suspend
                    ? "Current access ends immediately."
                    : "Restoration leaves previous credentials revoked."}
                </p>
                <label className="block text-sm">
                  Current password
                  <input
                    type="password"
                    name="password"
                    required
                    autoComplete="current-password"
                    className={field}
                  />
                </label>
                {action.suspend && (
                  <label className="block text-sm">
                    Reason code
                    <input
                      name="reason"
                      required
                      pattern="[A-Za-z0-9_\-]{2,64}"
                      className={field}
                    />
                  </label>
                )}
              </>
            )}
            {action.kind === "limits" && (
              <div className="grid gap-3 sm:grid-cols-2">
                {Object.entries(platformLimitCaps).map(([key, maximum]) => (
                  <label key={key} className="block text-sm">
                    {key.replace(/([A-Z])/g, " $1").toLowerCase()}
                    <input
                      type="number"
                      name={key}
                      min={key === "maxOrganizers" ? 1 : 0}
                      max={maximum}
                      step="1"
                      required
                      defaultValue={action.row.limits[key]}
                      className={field}
                    />
                  </label>
                ))}
                <label className="block text-sm">
                  Retention until (UTC)
                  <input
                    name="retentionUntil"
                    type="datetime-local"
                    defaultValue={action.row.retentionUntil?.slice(0, 16)}
                    className={field}
                  />
                </label>
                <label className="flex min-h-11 items-center gap-2 text-sm">
                  <input
                    name="bulkEmailEnabled"
                    type="checkbox"
                    defaultChecked={action.row.bulkEmailEnabled}
                  />{" "}
                  Enable bulk email
                </label>
              </div>
            )}
            {action.kind === "report" && (
              <>
                <p className="whitespace-pre-wrap wrap-anywhere">
                  {action.row.description}
                </p>
                {action.row.contactEmail && (
                  <p className="text-sm wrap-anywhere">
                    {action.row.contactEmail}
                  </p>
                )}
                {action.row.weddingId && (
                  <p className="text-sm wrap-anywhere">
                    Wedding ID {action.row.weddingId}
                  </p>
                )}
                {action.row.status === "OPEN" ? (
                  <>
                    <label className="block text-sm">
                      Resolution
                      <select name="status" className={field}>
                        <option value="RESOLVED">Resolved</option>
                        <option value="DISMISSED">Dismissed</option>
                      </select>
                    </label>
                    <label className="block text-sm">
                      Resolution code
                      <input
                        name="code"
                        required
                        pattern="[A-Za-z0-9_\-]{2,64}"
                        className={field}
                      />
                    </label>
                  </>
                ) : (
                  <p className="text-sm">
                    {action.row.status} · {action.row.resolutionCode}
                  </p>
                )}
              </>
            )}
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
            {(action.kind !== "report" || action.row.status === "OPEN") && (
              <button className={primary} disabled={busy}>
                {busy ? "Saving…" : "Confirm change"}
              </button>
            )}
          </form>
        </GuestDialog>
      )}
    </div>
  );
}
