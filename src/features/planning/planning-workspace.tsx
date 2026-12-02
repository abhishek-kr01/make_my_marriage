"use client";

import { notify } from "@/components/notifications";
import { toast } from "sonner";

import { WorkspacePageHeader } from "@/features/weddings/workspace-page-header";
import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { useSearchParams } from "next/navigation";
import { CalendarDays, ChevronRight, Plus, X } from "lucide-react";
import { accountInputClass } from "@/features/auth/auth-fields";
import { downloadImage } from "@/features/media/media-client";
import {
  organizerRequest,
  OrganizerRequestError,
  primary,
  secondary,
} from "@/features/organizers/organizer-client";
import { checklistTemplates } from "@/shared/contracts/checklists";
import {
  eventStatuses,
  eventVisibilities,
  expenseCategories,
  paymentMethods,
  priorities,
  taskStatuses,
  vendorCategories,
  vendorStatuses,
  type ExpenseSummary,
  type PlanningKind,
} from "@/shared/contracts/planning";
import type { Page } from "@/shared/contracts/organizers";
import { displayWeddingDate } from "@/shared/contracts/wedding-date";
import { formatPaise } from "@/shared/contracts/wedding-money";
import {
  ceremonies,
  options,
  PlanningForm,
  type PlanningOptions,
  type PlanningRecord,
} from "./planning-form";
import { titleCase, zonedTime } from "./planning-display";

const headings = {
  events: [
    "Events",
    "Plan ceremonies and coordinate the wedding schedule.",
    "Add event",
  ],
  tasks: [
    "Tasks & checklists",
    "Assign work and keep track of what’s ready.",
    "Create task",
  ],
  vendors: [
    "My vendors",
    "Keep contact details and service commitments together. Agreed costs are separate from actual expenses.",
    "Add vendor",
  ],
  expenses: [
    "Actual expenses",
    "Review recorded wedding payments in INR.",
    "Record expense",
  ],
} as const;
type Editor =
  | { type: "detail" | "edit" | "delete"; row: PlanningRecord }
  | { type: "create"; template?: string }
  | { type: "templates" };
type Dependencies = Record<
  "tasks" | "expenses" | "vendors" | "guests" | "albums" | "livestreams",
  number
>;
const card = "workspace-card";
const selectClass =
  "field-control max-w-full rounded-md border bg-card px-3 py-2";
const titleOf = (row: PlanningRecord) =>
  "name" in row
    ? row.name
    : "businessName" in row
      ? row.businessName
      : row.title;
const api = (kind: PlanningKind) => "/api/v1/" + kind;

function PlanningDialog({
  heading,
  pending,
  children,
  close,
}: {
  heading: string;
  pending: boolean;
  children: ReactNode;
  close: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => {
      dialog?.close();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby="planning-dialog-title"
      onCancel={(event) => {
        event.preventDefault();
        if (!pending) close();
      }}
      className="dialog-panel workspace-dialog"
    >
      <div className="workspace-dialog-header">
        <h2 id="planning-dialog-title" className="dialog-title">
          {heading}
        </h2>
        <button
          type="button"
          aria-label="Close dialog"
          className="grid size-11 shrink-0 place-items-center rounded-md hover:bg-secondary"
          disabled={pending}
          onClick={close}
        >
          <X size={19} />
        </button>
      </div>
      {children}
    </dialog>
  );
}

function TemplatePicker({
  choices,
  pending,
  apply,
}: {
  choices: PlanningOptions;
  pending: boolean;
  apply: (templateKey: string, items: string[], eventId?: string) => void;
}) {
  const [active, setActive] = useState("");
  const template = checklistTemplates.find((value) => value.key === active);
  const [checked, setChecked] = useState<string[]>([]);
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Select the tasks to add. Previously added items are reused.
      </p>
      {checklistTemplates.map((value) => (
        <button
          type="button"
          className={secondary + " mr-2"}
          key={value.key}
          aria-pressed={value.key === active}
          onClick={() => {
            setActive(value.key);
            setChecked([]);
          }}
        >
          {value.name}
        </button>
      ))}
      {template && (
        <form
          className="space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            apply(
              template.key,
              checked,
              String(new FormData(event.currentTarget).get("eventId") ?? "") ||
                undefined,
            );
          }}
        >
          <label className="block text-sm">
            Associated event
            <select name="eventId" className={accountInputClass}>
              <option value="">No event</option>
              {choices.events.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          {template.items.map((item) => (
            <label
              key={item.key}
              className="flex min-h-11 items-center gap-3 rounded-md border px-3 text-sm"
            >
              <input
                type="checkbox"
                checked={checked.includes(item.key)}
                onChange={(event) =>
                  setChecked(
                    event.target.checked
                      ? [...checked, item.key]
                      : checked.filter((key) => key !== item.key),
                  )
                }
              />
              {item.title}
              <span className="ml-auto text-muted-foreground">
                {titleCase(item.priority)}
              </span>
            </label>
          ))}
          <button className={primary} disabled={pending || !checked.length}>
            {pending ? "Applying…" : "Apply selected tasks"}
          </button>
        </form>
      )}
    </div>
  );
}

function describe(
  row: PlanningRecord,
  timezone: string,
  choices: PlanningOptions,
) {
  const linked = (
    id: string | undefined,
    values: PlanningOptions[keyof PlanningOptions],
  ) => values.find((value) => value.id === id)?.label;
  if ("name" in row)
    return [
      row.localStartDate ? displayWeddingDate(row.localStartDate) : "Undated",
      row.startsAt ? zonedTime(row.startsAt, timezone) : undefined,
      row.location?.venueName ?? row.location?.city,
      titleCase(row.visibility),
    ];
  if ("businessName" in row)
    return [
      row.category,
      row.eventIds
        .map((id) => linked(id, choices.events))
        .filter(Boolean)
        .join(", "),
      row.agreedCostInPaise !== undefined
        ? "Agreed " + formatPaise(row.agreedCostInPaise)
        : null,
    ];
  if ("amountInPaise" in row)
    return [
      row.category,
      displayWeddingDate(row.expenseDate),
      row.paymentMethod ? titleCase(row.paymentMethod) : null,
      row.eventLabelSnapshot,
      row.vendorLabelSnapshot,
    ];
  return [
    titleCase(row.priority) + (row.overdue ? " · Overdue" : ""),
    row.dueDate ? displayWeddingDate(row.dueDate) : "No due date",
    linked(row.eventId, choices.events),
    linked(row.assignedMembershipId, choices.members),
  ];
}

export function PlanningWorkspace({
  kind,
  initial,
  options: choices,
  initialSummary,
  timezone,
  today,
  customCategories,
  receiptEnabled,
}: {
  kind: PlanningKind;
  initial: Page<PlanningRecord>;
  options: PlanningOptions;
  initialSummary: ExpenseSummary | null;
  timezone: string;
  today: string;
  customCategories: string[];
  receiptEnabled: boolean;
}) {
  const params = useSearchParams();
  const queryId = params.get("record");
  const [listing, setListing] = useState(initial);
  const [filters, setFilters] = useState<Record<string, string>>({});
  const [summary, setSummary] = useState(initialSummary);
  const [editor, setEditor] = useState<Editor | null>(null);
  const [dependencies, setDependencies] = useState<Dependencies>();
  const [pending, setPending] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [formError, setFormError] = useState("");
  const [revisionConflict, setRevisionConflict] = useState(false);
  const [board, setBoard] = useState(false);
  const [title, subtitle, add] = headings[kind];

  useEffect(() => {
    if (!queryId || !/^[a-f\d]{24}$/i.test(queryId)) return;
    let live = true;
    void organizerRequest<{ data: PlanningRecord }>(
      api(kind) + "/" + queryId,
    ).then(
      ({ data }) => {
        if (live) setEditor({ type: "detail", row: data });
      },
      () => {
        if (live) setLoadError("This record is unavailable.");
      },
    );
    return () => {
      live = false;
    };
  }, [kind, queryId]);

  async function load(next = filters, page = 1) {
    setLoading(true);
    setLoadError("");
    const search = new URLSearchParams(
      Object.entries(next).filter(([, value]) => Boolean(value)),
    );
    try {
      const [rows, totals] = await Promise.all([
        organizerRequest<Page<PlanningRecord>>(
          api(kind) +
            "?" +
            new URLSearchParams([
              ...search,
              ["page", String(page)],
              ["limit", kind === "tasks" ? "100" : "20"],
            ]),
        ),
        kind === "expenses"
          ? organizerRequest<{ data: ExpenseSummary }>(
              api(kind) + "/summary?" + search,
            )
          : null,
      ]);
      setListing(rows);
      if (totals) setSummary(totals.data);
    } catch (failure) {
      setLoadError(
        failure instanceof Error
          ? failure.message
          : "Unable to load these records.",
      );
    } finally {
      setLoading(false);
    }
  }

  function open(value: Editor | null) {
    setEditor(value);
    setFormError("");
    setRevisionConflict(false);
    setDependencies(undefined);
  }
  function filter(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const chosen = Object.fromEntries(
      [...new FormData(event.currentTarget)]
        .map(([key, value]) => [key, String(value).trim()])
        .filter(([, v]) => v),
    );
    setFilters(chosen);
    void load(chosen);
  }
  function recordFailure(failure: unknown) {
    setFormError(
      failure instanceof Error
        ? failure.message
        : "The request could not be completed.",
    );
    setRevisionConflict(
      failure instanceof OrganizerRequestError &&
        failure.code === "REVISION_CONFLICT",
    );
  }
  async function save(fields: Record<string, unknown>, row?: PlanningRecord) {
    setPending(true);
    setFormError("");
    try {
      await organizerRequest(
        api(kind) + (row ? "/" + row.id : ""),
        row ? "PATCH" : "POST",
        fields,
      );
      open(null);
      notify(row ? "Changes saved." : "Record added.");
      await load(filters, listing.meta.page);
    } catch (failure) {
      recordFailure(failure);
    } finally {
      setPending(false);
    }
  }
  async function remove(row: PlanningRecord, detach: boolean) {
    setPending(true);
    setFormError("");
    try {
      await organizerRequest(
        api(kind) +
          "/" +
          row.id +
          "?expectedRevision=" +
          row.revision +
          (detach ? "&detach=true" : ""),
        "DELETE",
      );
      open(null);
      notify("Record deleted.");
      await load(
        filters,
        listing.data.length === 1
          ? Math.max(1, listing.meta.page - 1)
          : listing.meta.page,
      );
    } catch (failure) {
      recordFailure(failure);
    } finally {
      setPending(false);
    }
  }
  async function prepareDelete(row: PlanningRecord) {
    open({ type: "delete", row });
    if (kind !== "events") return;
    setPending(true);
    try {
      setDependencies(
        (
          await organizerRequest<{ data: Dependencies }>(
            api(kind) + "/" + row.id + "/dependencies",
          )
        ).data,
      );
    } catch (failure) {
      recordFailure(failure);
    } finally {
      setPending(false);
    }
  }
  async function move(row: PlanningRecord, status: string) {
    if (pending || !("status" in row) || row.status === status) return;
    setPending(true);
    setLoadError("");
    const progress = toast.loading("Updating task status…");
    try {
      await organizerRequest(api(kind) + "/" + row.id, "PATCH", {
        expectedRevision: row.revision,
        status,
      });
      notify("Task status updated.");
      await load(filters, listing.meta.page);
    } catch (failure) {
      setLoadError(
        failure instanceof Error
          ? failure.message
          : "The task stayed in its previous status.",
      );
      await load(filters, listing.meta.page);
      if (failure instanceof Error) setLoadError(failure.message);
    } finally {
      toast.dismiss(progress);
      setPending(false);
    }
  }
  async function applyTemplate(
    template: string,
    itemKeys: string[],
    eventId?: string,
  ) {
    setPending(true);
    setFormError("");
    try {
      const response = await fetch(
        "/api/v1/checklist-templates/" + template + "/apply",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Idempotency-Key": crypto.randomUUID(),
          },
          body: JSON.stringify({ itemKeys, eventId }),
          signal: AbortSignal.timeout(15_000),
        },
      );
      const result = await response.json();
      if (!response.ok)
        throw new Error(
          result.error?.message ?? "Unable to apply this template.",
        );
      notify(
        result.data.created.length +
          " tasks added. " +
          result.data.existing.length +
          " already existed.",
      );
      open(null);
      await load(filters, 1);
    } catch (failure) {
      recordFailure(failure);
    } finally {
      setPending(false);
    }
  }
  async function reloadRecord(row: PlanningRecord) {
    setPending(true);
    try {
      const latest = await organizerRequest<{ data: PlanningRecord }>(
        api(kind) + "/" + row.id,
      );
      open({ type: "detail", row: latest.data });
    } catch (failure) {
      recordFailure(failure);
    } finally {
      setPending(false);
    }
  }

  const editorRow = editor && "row" in editor ? editor.row : undefined;
  const dependenciesPresent = Boolean(
    dependencies && Object.values(dependencies).some(Boolean),
  );
  const categories = [
    ...new Set([
      ...(kind === "vendors" ? vendorCategories : expenseCategories),
      ...customCategories,
    ]),
  ];
  function rowCard(row: PlanningRecord) {
    const status = "status" in row ? row.status : undefined;
    const details = describe(row, timezone, choices)
      .filter(Boolean)
      .join(" · ");
    return (
      <li
        key={row.id}
        className={
          board && kind === "tasks"
            ? card
            : "min-w-0 px-(--workspace-inset) py-2 @min-[45rem]:grid @min-[45rem]:grid-cols-[minmax(11rem,1fr)_minmax(12rem,1fr)_auto] @min-[45rem]:items-center @min-[45rem]:gap-x-4 [&>div]:col-span-full [&>label]:col-span-full"
        }
        draggable={board && kind === "tasks" && !pending}
        onDragStart={(event) => {
          event.dataTransfer.setData("text/plain", row.id);
          event.dataTransfer.effectAllowed = "move";
        }}
      >
        <button
          type="button"
          onClick={() => open({ type: "detail", row })}
          className="flex min-h-11 w-full flex-wrap items-center justify-between gap-x-3 gap-y-1 text-left hover:text-primary"
        >
          <span className="min-w-0 break-words font-semibold">
            {titleOf(row)}
          </span>
          {"amountInPaise" in row ? (
            <span className="shrink-0 text-sm font-semibold text-primary">
              {formatPaise(row.amountInPaise)}
            </span>
          ) : (
            <ChevronRight
              size={17}
              className="shrink-0 text-primary"
              aria-hidden="true"
            />
          )}
        </button>
        {details && (
          <p className="text-sm text-muted-foreground wrap-anywhere">
            {details}
          </p>
        )}
        {status && !(kind === "tasks" && board) && (
          <span className="mt-3 inline-block rounded-full bg-primary-tint px-2.5 py-1 text-xs font-medium text-primary">
            {titleCase(status)}
          </span>
        )}
        {kind === "tasks" && status && (
          <label
            className={
              board
                ? "mt-3 block text-sm font-medium"
                : "mt-2 block max-w-52 text-sm font-medium"
            }
          >
            Change status
            <select
              aria-label={"Change status for " + titleOf(row)}
              className={accountInputClass}
              value={status}
              disabled={pending}
              onChange={(event) => void move(row, event.target.value)}
            >
              {options(taskStatuses)}
            </select>
          </label>
        )}
        {"businessName" in row && (
          <div className="mt-2 flex flex-wrap gap-3 text-sm font-semibold text-primary">
            {row.phone && (
              <a
                className="inline-flex min-h-11 items-center"
                href={"tel:" + row.phone.replace(/[^+\d]/g, "")}
              >
                Phone
              </a>
            )}
            {row.email && (
              <a
                className="inline-flex min-h-11 items-center"
                href={"mailto:" + row.email}
              >
                Email
              </a>
            )}
            {row.phone?.trim().startsWith("+") && (
              <a
                className="inline-flex min-h-11 items-center"
                href={"https://wa.me/" + row.phone.replace(/\D/g, "")}
                rel="noopener noreferrer"
                target="_blank"
              >
                WhatsApp
              </a>
            )}
          </div>
        )}
      </li>
    );
  }

  return (
    <div className="workspace-page">
      <WorkspacePageHeader
        title={title}
        description={subtitle}
        actions={
          <>
            {kind === "tasks" && (
              <button
                className={secondary}
                type="button"
                onClick={() => open({ type: "templates" })}
              >
                Browse templates
              </button>
            )}
            <button
              className={primary}
              type="button"
              onClick={() => open({ type: "create" })}
            >
              <Plus size={17} />
              {add}
            </button>
          </>
        }
      />
      {summary && (
        <section
          className="workspace-card grid items-start gap-3 @min-[48rem]:grid-cols-[minmax(10rem,1fr)_minmax(0,2fr)]"
          aria-label="Expense totals"
        >
          <div className="min-w-0 space-y-1">
            <p className="font-semibold">
              {Object.keys(filters).length
                ? "Filtered actual expenses"
                : "Total actual expenses"}
            </p>
            <p className="break-words font-editorial text-3xl">
              {formatPaise(summary.totalInPaise)}
            </p>
          </div>
          <div className="grid gap-2 sm:grid-cols-3">
            {(
              [
                [
                  "By category",
                  summary.byCategory.map(({ category, amountInPaise }) => ({
                    label: category,
                    amountInPaise,
                  })),
                ],
                ["By event", summary.byEvent],
                ["By vendor", summary.byVendor],
              ] as const
            ).map(([label, values]) => (
              <details
                key={label}
                className="rounded-md border bg-background px-3"
              >
                <summary className="min-h-11 cursor-pointer py-3 text-sm font-medium">
                  {label}
                </summary>
                {values.length === 0 && (
                  <p className="pb-3 text-sm text-muted-foreground">
                    No entries yet.
                  </p>
                )}
                <ul className={values.length ? "pb-3" : ""}>
                  {values.map((value, index) => (
                    <li
                      key={value.label + index}
                      className="mt-2 flex justify-between gap-2 text-sm"
                    >
                      <span className="break-all">{value.label}</span>
                      <span className="shrink-0">
                        {formatPaise(value.amountInPaise)}
                      </span>
                    </li>
                  ))}
                </ul>
              </details>
            ))}
          </div>
        </section>
      )}
      {kind === "vendors" && (
        <section
          className="workspace-totals max-sm:grid-cols-2 max-sm:[&>:last-child:nth-child(odd)]:col-span-2"
          aria-label="Vendor totals"
        >
          <p className="workspace-total">
            <strong className="tabular-nums">{listing.meta.total}</strong>{" "}
            {Object.keys(filters).length ? "matching vendors" : "total vendors"}
          </p>
          {!Object.keys(filters).length &&
            listing.meta.total <= listing.data.length &&
            ["CONFIRMED", "CONTACTED"].map((status) => (
              <p className="workspace-total" key={status}>
                <strong className="tabular-nums">
                  {
                    listing.data.filter(
                      (row) => "status" in row && row.status === status,
                    ).length
                  }
                </strong>{" "}
                {titleCase(status).toLowerCase()}
              </p>
            ))}
        </section>
      )}
      <form
        key={Object.keys(filters).length === 0 ? "clear" : "filtered"}
        onSubmit={filter}
        className="workspace-toolbar grid grid-cols-[repeat(auto-fit,minmax(min(100%,9rem),1fr))] items-end gap-2 sm:flex sm:flex-wrap [&>label]:min-w-0 [&>label]:max-w-full max-sm:[&_select]:px-2"
      >
        <label className="col-span-full block w-full min-w-0 text-sm font-medium sm:w-64 xl:w-72">
          Search
          <input
            type="search"
            name="q"
            defaultValue={filters.q}
            className={accountInputClass}
            maxLength={100}
          />
        </label>
        {kind !== "expenses" && (
          <label className="grid gap-1 text-sm font-medium">
            Status
            <select
              name="status"
              className={selectClass}
              defaultValue={filters.status}
            >
              <option value="">All statuses</option>
              {options(
                kind === "events"
                  ? eventStatuses
                  : kind === "tasks"
                    ? taskStatuses
                    : vendorStatuses,
              )}
            </select>
          </label>
        )}
        {(kind === "expenses" || kind === "vendors") && (
          <label className="grid gap-1 text-sm font-medium">
            Category
            <select
              name="category"
              className={selectClass}
              defaultValue={filters.category}
            >
              <option value="">All categories</option>
              {options(categories)}
            </select>
          </label>
        )}
        {kind !== "events" && (
          <label className="grid min-w-0 gap-1 text-sm font-medium">
            Event
            <select
              name="eventId"
              className={selectClass}
              defaultValue={filters.eventId}
            >
              <option value="">All events</option>
              {choices.events.map((choice) => (
                <option key={choice.id} value={choice.id}>
                  {choice.label}
                </option>
              ))}
            </select>
          </label>
        )}
        {kind === "events" && (
          <label className="grid gap-1 text-sm font-medium">
            Visibility
            <select
              name="visibility"
              className={selectClass}
              defaultValue={filters.visibility}
            >
              <option value="">Any visibility</option>
              {options(eventVisibilities)}
            </select>
          </label>
        )}
        {(kind === "events" || kind === "expenses") &&
          ["from", "to"].map((date) => (
            <label key={date} className="grid gap-1 text-sm font-medium">
              {titleCase(date)}
              <input
                className={selectClass}
                type="date"
                name={date}
                defaultValue={filters[date]}
              />
            </label>
          ))}
        {kind === "expenses" && (
          <>
            <label className="grid min-w-0 gap-1 text-sm font-medium">
              Vendor
              <select
                name="vendorId"
                className={selectClass}
                defaultValue={filters.vendorId}
              >
                <option value="">All vendors</option>
                {choices.vendors.map((choice) => (
                  <option key={choice.id} value={choice.id}>
                    {choice.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="grid gap-1 text-sm font-medium">
              Payment method
              <select
                name="paymentMethod"
                className={selectClass}
                defaultValue={filters.paymentMethod}
              >
                <option value="">All methods</option>
                {options(paymentMethods)}
              </select>
            </label>
          </>
        )}
        {kind === "tasks" && (
          <>
            <label className="grid gap-1 text-sm font-medium">
              Priority
              <select
                name="priority"
                className={selectClass}
                defaultValue={filters.priority}
              >
                <option value="">All priorities</option>
                {options(priorities)}
              </select>
            </label>
            <label className="inline-flex min-h-11 items-center gap-2 text-sm">
              <input
                type="checkbox"
                name="mine"
                value="true"
                defaultChecked={Boolean(filters.mine)}
              />
              My tasks
            </label>
            <label className="inline-flex min-h-11 items-center gap-2 text-sm">
              <input
                type="checkbox"
                name="overdue"
                value="true"
                defaultChecked={Boolean(filters.overdue)}
              />
              Overdue
            </label>
          </>
        )}
        <button className={secondary} disabled={loading}>
          Apply filters
        </button>
        {Object.keys(filters).length > 0 && (
          <button
            className={secondary}
            type="button"
            onClick={() => {
              setFilters({});
              void load({});
            }}
          >
            Clear filters
          </button>
        )}
      </form>
      {kind === "tasks" && (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className={board ? secondary : primary}
            aria-pressed={!board}
            onClick={() => setBoard(false)}
          >
            List
          </button>
          <button
            type="button"
            className={board ? primary : secondary}
            aria-pressed={board}
            onClick={() => setBoard(true)}
          >
            Kanban
          </button>
        </div>
      )}
      {loadError && (
        <div className={card + " space-y-2"}>
          <p role="alert" className="text-destructive">
            {loadError}
          </p>
          <button
            className={secondary}
            onClick={() => void load(filters, listing.meta.page)}
          >
            Retry
          </button>
        </div>
      )}
      {loading ? (
        <p role="status" className={card}>
          Loading records…
        </p>
      ) : listing.data.length ? (
        board && kind === "tasks" ? (
          <div className="grid items-start gap-4 @min-[48rem]:grid-cols-3">
            {taskStatuses.map((status) => (
              <section
                key={status}
                className="min-w-0 space-y-3 rounded-xl border bg-secondary/30 p-3"
                onDragOver={(event) => event.preventDefault()}
                onDrop={(event) => {
                  event.preventDefault();
                  const row = listing.data.find(
                    (row) =>
                      row.id === event.dataTransfer.getData("text/plain"),
                  );
                  if (row) void move(row, status);
                }}
              >
                <h2 className="font-semibold">{titleCase(status)}</h2>
                <ul className="space-y-2">
                  {listing.data
                    .filter((row) => "status" in row && row.status === status)
                    .map(rowCard)}
                </ul>
              </section>
            ))}
          </div>
        ) : (
          <ul className="workspace-panel divide-y">
            {listing.data.map(rowCard)}
          </ul>
        )
      ) : (
        !loadError && (
          <section className="workspace-empty space-y-2">
            <h2 className="card-title flex items-center gap-2 text-foreground">
              <CalendarDays
                size={18}
                className="shrink-0 text-primary"
                aria-hidden="true"
              />
              {Object.keys(filters).length
                ? "No matching records"
                : kind === "events"
                  ? "Start your wedding schedule"
                  : "Nothing recorded yet"}
            </h2>
            {Object.keys(filters).length === 0 &&
              (kind === "events" ? (
                <div className="flex flex-wrap gap-2">
                  {ceremonies.map((name) => (
                    <button
                      className={secondary}
                      key={name}
                      onClick={() => open({ type: "create", template: name })}
                    >
                      {name}
                    </button>
                  ))}
                </div>
              ) : (
                <button
                  className={secondary}
                  onClick={() => open({ type: "create" })}
                >
                  {add}
                </button>
              ))}
          </section>
        )
      )}
      {listing.meta.totalPages > 1 && (
        <div className="flex flex-wrap justify-between gap-2">
          <button
            className={secondary}
            disabled={listing.meta.page <= 1 || loading}
            onClick={() => void load(filters, listing.meta.page - 1)}
          >
            Previous
          </button>
          <p className="self-center text-sm text-muted-foreground">
            Page {listing.meta.page} of {listing.meta.totalPages}
          </p>
          <button
            className={secondary}
            disabled={listing.meta.page >= listing.meta.totalPages || loading}
            onClick={() => void load(filters, listing.meta.page + 1)}
          >
            Next
          </button>
        </div>
      )}
      {editor && (
        <PlanningDialog
          pending={pending}
          close={() => open(null)}
          heading={
            editor.type === "create"
              ? add
              : editor.type === "templates"
                ? "Checklist templates"
                : editor.type === "delete"
                  ? "Delete record"
                  : editor.type === "edit"
                    ? "Edit " + titleOf(editor.row)
                    : titleOf(editor.row)
          }
        >
          {formError && (
            <p
              role="alert"
              className="mb-4 rounded-md border border-destructive/30 p-3 text-sm text-destructive"
            >
              {formError}
            </p>
          )}
          {revisionConflict && editorRow && (
            <button
              className={secondary + " mb-4"}
              disabled={pending}
              onClick={() => void reloadRecord(editorRow)}
            >
              Load latest version
            </button>
          )}
          {(editor.type === "create" || editor.type === "edit") && (
            <PlanningForm
              key={editor.type + (editorRow?.id ?? "")}
              kind={kind}
              row={editorRow}
              choices={choices}
              timezone={timezone}
              today={today}
              customCategories={customCategories}
              receiptEnabled={receiptEnabled}
              template={editor.type === "create" ? editor.template : undefined}
              busy={pending}
              onSave={(fields) => void save(fields, editorRow)}
              onCancel={() => open(null)}
            />
          )}
          {editor.type === "templates" && (
            <TemplatePicker
              choices={choices}
              pending={pending}
              apply={(template, itemKeys, eventId) =>
                void applyTemplate(template, itemKeys, eventId)
              }
            />
          )}
          {editor.type === "detail" && (
            <div className="space-y-4">
              <p className="break-words text-sm text-muted-foreground">
                {describe(editor.row, timezone, choices)
                  .filter(Boolean)
                  .join(" · ")}
              </p>
              {"status" in editor.row && (
                <p className="text-sm font-semibold">
                  {titleCase(editor.row.status)}
                </p>
              )}
              {"description" in editor.row && editor.row.description && (
                <p className="break-words whitespace-pre-wrap">
                  {editor.row.description}
                </p>
              )}
              {"notes" in editor.row && editor.row.notes && (
                <p className="break-words whitespace-pre-wrap">
                  {editor.row.notes}
                </p>
              )}
              {"receiptAssetId" in editor.row && editor.row.receiptAssetId && (
                <button
                  type="button"
                  className={secondary}
                  onClick={() => {
                    if (
                      "receiptAssetId" in editor.row &&
                      editor.row.receiptAssetId
                    )
                      void downloadImage(editor.row.receiptAssetId).catch(
                        recordFailure,
                      );
                  }}
                >
                  Download private receipt
                </button>
              )}
              {"websiteUrl" in editor.row && editor.row.websiteUrl && (
                <a
                  className="font-semibold text-primary underline"
                  href={editor.row.websiteUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Visit vendor website
                </a>
              )}
              <div className="flex flex-wrap gap-2 border-t pt-4">
                <button
                  className={primary}
                  onClick={() => open({ type: "edit", row: editor.row })}
                >
                  Edit record
                </button>
                <button
                  className={secondary + " text-destructive"}
                  onClick={() => void prepareDelete(editor.row)}
                >
                  Delete record
                </button>
              </div>
            </div>
          )}
          {editor.type === "delete" && (
            <form
              className="space-y-4"
              onSubmit={(event) => {
                event.preventDefault();
                void remove(
                  editor.row,
                  new FormData(event.currentTarget).has("detach"),
                );
              }}
            >
              <p className="break-words text-sm">
                Delete <strong>{titleOf(editor.row)}</strong>?
              </p>
              {kind === "vendors" && (
                <p className="text-sm text-muted-foreground">
                  Linked expenses keep their recorded vendor name and amount.
                </p>
              )}
              {kind === "events" && pending && !dependencies && (
                <p role="status">Checking linked records…</p>
              )}
              {dependenciesPresent && dependencies && (
                <>
                  <ul className="grid grid-cols-2 gap-2 text-sm">
                    {Object.entries(dependencies)
                      .filter(([, count]) => count)
                      .map(([name, count]) => (
                        <li key={name}>
                          {count} {name}
                        </li>
                      ))}
                  </ul>
                  <label className="flex items-start gap-2 text-sm">
                    <input type="checkbox" name="detach" required />
                    Detach linked records where eligible. Linked expenses and
                    tasks are kept.
                  </label>
                </>
              )}
              <div className="flex flex-wrap justify-end gap-2 border-t pt-4">
                <button
                  className={secondary}
                  type="button"
                  disabled={pending}
                  onClick={() => open({ type: "detail", row: editor.row })}
                >
                  Go back
                </button>
                <button
                  className={primary}
                  disabled={pending || (kind === "events" && !dependencies)}
                >
                  {pending ? "Please wait…" : "Delete permanently"}
                </button>
              </div>
            </form>
          )}
        </PlanningDialog>
      )}
    </div>
  );
}
