"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { accountInputClass } from "@/features/auth/auth-fields";
import { uploadImage } from "@/features/media/media-client";
import { imageTypes } from "@/shared/contracts/media";
import { primary, secondary } from "@/features/organizers/organizer-client";
import {
  eventStatuses,
  eventVisibilities,
  expenseCategories,
  paymentMethods,
  priorities,
  taskStatuses,
  vendorCategories,
  vendorStatuses,
  type PlanningDTO,
  type PlanningKind,
} from "@/shared/contracts/planning";
import { localInstant, titleCase, zonedTime } from "./planning-display";

export type PlanningRecord = PlanningDTO[PlanningKind];
export type PlanningOptions = Record<
  "events" | "vendors" | "members",
  { id: string; label: string }[]
>;
export const ceremonies = [
  "Engagement",
  "Mehendi",
  "Haldi",
  "Sangeet",
  "Wedding Ceremony",
  "Reception",
];
type Data = Record<string, unknown>;

function label(text: string, field: ReactNode) {
  return (
    <label className="block min-w-0 text-sm font-semibold">
      {text}
      {field}
    </label>
  );
}
export function options(values: readonly string[]) {
  return values.map((value) => (
    <option key={value} value={value}>
      {titleCase(value)}
    </option>
  ));
}
function relationship(
  name: string,
  title: string,
  data: Data,
  choices: PlanningOptions[keyof PlanningOptions],
  multiple = false,
) {
  return label(
    title,
    <select
      name={name}
      className={accountInputClass}
      multiple={multiple}
      defaultValue={
        multiple ? ((data[name] as string[]) ?? []) : String(data[name] ?? "")
      }
    >
      {!multiple && <option value="">None</option>}
      {choices.map((choice) => (
        <option key={choice.id} value={choice.id}>
          {choice.label}
        </option>
      ))}
    </select>,
  );
}

export function PlanningForm({
  kind,
  row,
  choices,
  timezone,
  today,
  template,
  customCategories,
  receiptEnabled,
  busy,
  onSave,
  onCancel,
}: {
  kind: PlanningKind;
  row?: PlanningRecord;
  choices: PlanningOptions;
  timezone: string;
  today: string;
  template?: string;
  customCategories: string[];
  receiptEnabled: boolean;
  busy: boolean;
  onSave: (data: Data) => void;
  onCancel: () => void;
}) {
  const data = (row ?? {}) as Data;
  const [name, setName] = useState(String(data.name ?? template ?? ""));
  const [formError, setFormError] = useState("");
  const [receiptFile, setReceiptFile] = useState<File>();
  const [receiptAsset, setReceiptAsset] = useState<string>();
  const [receiptPending, setReceiptPending] = useState(false);
  const [receiptError, setReceiptError] = useState("");

  async function uploadReceipt() {
    if (!receiptFile || receiptPending) return;
    setReceiptError("");
    setReceiptPending(true);
    try {
      setReceiptAsset(await uploadImage(receiptFile, { purpose: "RECEIPT" }));
      setReceiptFile(undefined);
    } catch (failure) {
      setReceiptError(
        failure instanceof Error
          ? failure.message
          : "The receipt could not be saved.",
      );
    } finally {
      setReceiptPending(false);
    }
  }
  const [status, setStatus] = useState(
    String(
      data.status ??
        (kind === "events"
          ? "DRAFT"
          : kind === "tasks"
            ? "PENDING"
            : "SHORTLISTED"),
    ),
  );
  const [visibility, setVisibility] = useState(
    String(data.visibility ?? "ORGANIZERS_ONLY"),
  );
  const [payer, setPayer] = useState(String(data.paidByMembershipId ?? ""));
  const [confirmGuestImpact, setConfirmGuestImpact] = useState(false);
  const titleField =
    kind === "events" ? "name" : kind === "vendors" ? "businessName" : "title";
  const categories = [
    ...new Set([
      ...(kind === "vendors" ? vendorCategories : expenseCategories),
      ...customCategories,
      ...(typeof data.category === "string" ? [data.category] : []),
    ]),
  ];
  const location = data.location as Record<string, string> | undefined;
  const amount = data.amountInPaise ?? data.agreedCostInPaise;
  const input = (
    field: string,
    title: string,
    type = "text",
    required = false,
    initial?: string,
  ) =>
    label(
      title,
      <input
        type={type}
        name={field}
        required={required}
        className={accountInputClass}
        defaultValue={initial ?? String(data[field] ?? "")}
        maxLength={type === "text" ? 160 : undefined}
      />,
    );
  const select = (
    field: string,
    title: string,
    values: readonly string[],
    fallback = "",
    optional = false,
  ) =>
    label(
      title,
      <select
        name={field}
        className={accountInputClass}
        defaultValue={String(data[field] ?? fallback)}
      >
        {optional && <option value="">None</option>}
        {options(values)}
      </select>,
    );

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (receiptPending) return;
    setFormError("");
    const form = new FormData(event.currentTarget);
    const fields: Data = { ...(row ? { expectedRevision: row.revision } : {}) };
    const read = (key: string) => String(form.get(key) ?? "").trim();
    const value = (key: string, required = false) => {
      const val = read(key);
      if (val || required) fields[key] = val;
      else if (row && data[key] !== undefined) fields[key] = null;
    };
    function money(field: string, label: string, optional = false) {
      const amount = read(field);
      if (!amount && optional) {
        if (row && data[field] !== undefined) fields[field] = null;
        return;
      }
      if (!/^\d+(?:\.\d{1,2})?$/.test(amount))
        throw new Error("Enter " + label + " with up to two decimal places.");
      const [whole, fraction = ""] = amount.split(".");
      const paise = Number(
        BigInt(whole) * BigInt(100) + BigInt(fraction.padEnd(2, "0")),
      );
      if (!Number.isSafeInteger(paise) || (!optional && paise < 1))
        throw new Error("Enter a valid " + label + ".");
      fields[field] = paise;
    }
    try {
      value(titleField, true);
      if (kind === "events" || kind === "tasks") {
        value("description");
        fields.status = status;
      }
      if (kind === "events" || kind === "vendors") {
        const venueName = read("venueName"),
          city = read("city"),
          addressLine1 = read("addressLine1");
        if (venueName || city || addressLine1 || location) {
          const updated = {
            ...location,
            countryCode: location?.countryCode ?? "IN",
          };
          for (const [key, entry] of Object.entries({
            venueName,
            city,
            addressLine1,
          })) {
            if (entry) Object.assign(updated, { [key]: entry });
            else delete (updated as Record<string, string>)[key];
          }
          if (
            kind === "events" &&
            !venueName &&
            !city &&
            !addressLine1 &&
            Object.keys(updated).length === 1
          )
            fields.location = null;
          else fields.location = updated;
        }
      }
      if (kind === "events") {
        fields.visibility = visibility;
        for (const key of [
          "localStartDate",
          "localEndDate",
          "coordinatorMembershipId",
          "dressCode",
        ])
          value(key);
        for (const [key, date] of [
          ["startsAt", "localStartDate"],
          ["endsAt", "localEndDate"],
        ] as const) {
          const time = read(key);
          const localDate = read(date) || read("localStartDate");
          const previousDate = data[date] ?? data.localStartDate;
          const previousTime = data[key];
          if (time) {
            fields[key] =
              typeof previousTime === "string" &&
              localDate === previousDate &&
              time === zonedTime(previousTime, timezone)
                ? previousTime
                : localInstant(localDate, time, timezone);
          } else if (row && data[key] !== undefined) fields[key] = null;
        }
        if (row) fields.confirmGuestImpact = confirmGuestImpact;
      }
      if (kind === "tasks") {
        fields.priority = read("priority");
        for (const key of ["eventId", "assignedMembershipId", "dueDate"])
          value(key);
      }
      if (kind === "vendors" || kind === "expenses") {
        value("category", true);
        value("notes");
      }
      if (kind === "vendors") {
        fields.status = status;
        fields.eventIds = form.getAll("eventIds");
        for (const key of [
          "contactPerson",
          "phone",
          "email",
          "websiteUrl",
          "socialUrl",
        ])
          value(key);
        money("agreedCostInPaise", "agreed cost", true);
      }
      if (kind === "expenses") {
        value("expenseDate", true);
        for (const key of [
          "eventId",
          "vendorId",
          "paidByMembershipId",
          "paymentMethod",
        ])
          value(key);
        if (!payer) value("paidByLabel");
        else if (row && data.paidByLabel !== undefined)
          fields.paidByLabel = null;
        money("amountInPaise", "amount");
        if (receiptAsset) fields.receiptAssetId = receiptAsset;
        else if (row && data.receiptAssetId && form.has("detachReceipt"))
          fields.receiptAssetId = null;
      }
      if (row) {
        for (const [key, value] of Object.entries(fields)) {
          if (JSON.stringify(value) === JSON.stringify(data[key]))
            delete fields[key];
        }
      }
      onSave(fields);
    } catch (failure) {
      setFormError(
        failure instanceof Error
          ? failure.message
          : "Check the fields and try again.",
      );
    }
  }

  return (
    <form className="space-y-4" onSubmit={submit}>
      {kind === "events" && !row && (
        <div className="flex flex-wrap gap-2" aria-label="Suggested ceremonies">
          {ceremonies.map((ceremony) => (
            <button
              key={ceremony}
              type="button"
              className={secondary}
              onClick={() => setName(ceremony)}
            >
              {ceremony}
            </button>
          ))}
        </div>
      )}
      {kind === "events"
        ? label(
            "Event name",
            <input
              name="name"
              className={accountInputClass}
              required
              maxLength={120}
              value={name}
              onChange={(event) => setName(event.target.value)}
            />,
          )
        : input(
            titleField,
            kind === "vendors"
              ? "Business name"
              : kind === "tasks"
                ? "Task title"
                : "Expense title",
            "text",
            true,
          )}
      <div className="grid gap-4 sm:grid-cols-2">
        {kind !== "expenses" &&
          label(
            "Status",
            <select
              name="status"
              className={accountInputClass}
              value={status}
              onChange={(event) => setStatus(event.target.value)}
            >
              {options(
                kind === "events"
                  ? eventStatuses
                  : kind === "tasks"
                    ? taskStatuses
                    : vendorStatuses,
              )}
            </select>,
          )}
        {kind === "events" &&
          label(
            "Visibility",
            <select
              name="visibility"
              className={accountInputClass}
              value={visibility}
              onChange={(event) => setVisibility(event.target.value)}
            >
              {options(eventVisibilities)}
            </select>,
          )}
        {kind === "events" &&
          input("localStartDate", "Start date", "date", status === "SCHEDULED")}
        {kind === "events" && input("localEndDate", "End date", "date")}
        {kind === "events" &&
          input(
            "startsAt",
            "Start time (" + timezone + ")",
            "time",
            false,
            data.startsAt ? zonedTime(String(data.startsAt), timezone) : "",
          )}
        {kind === "events" &&
          input(
            "endsAt",
            "End time (" + timezone + ")",
            "time",
            false,
            data.endsAt ? zonedTime(String(data.endsAt), timezone) : "",
          )}
        {kind === "tasks" &&
          select("priority", "Priority", priorities, "MEDIUM")}
        {kind === "tasks" && input("dueDate", "Due date", "date")}
        {(kind === "expenses" || kind === "vendors") &&
          select("category", "Category", categories)}
        {kind === "expenses" &&
          input(
            "expenseDate",
            "Expense date",
            "date",
            true,
            String(data.expenseDate ?? today),
          )}
        {(kind === "expenses" || kind === "vendors") &&
          label(
            kind === "expenses" ? "Amount in rupees" : "Agreed cost in rupees",
            <input
              name={kind === "expenses" ? "amountInPaise" : "agreedCostInPaise"}
              className={accountInputClass}
              inputMode="decimal"
              maxLength={20}
              required={kind === "expenses"}
              defaultValue={
                typeof amount === "number"
                  ? Math.floor(amount / 100) +
                    "." +
                    String(amount % 100).padStart(2, "0")
                  : ""
              }
            />,
          )}
        {(kind === "tasks" || kind === "expenses") &&
          relationship("eventId", "Event", data, choices.events)}
        {kind === "tasks" &&
          relationship(
            "assignedMembershipId",
            "Assigned organizer",
            data,
            choices.members,
          )}
        {kind === "events" &&
          relationship(
            "coordinatorMembershipId",
            "Coordinator",
            data,
            choices.members,
          )}
        {kind === "events" && input("dressCode", "Dress code")}
        {kind === "expenses" &&
          relationship("vendorId", "Vendor", data, choices.vendors)}
        {kind === "vendors" && input("contactPerson", "Contact person")}
        {kind === "vendors" && input("phone", "Phone", "tel")}
        {kind === "vendors" && input("email", "Email", "email")}
        {kind === "vendors" && input("websiteUrl", "Website", "url")}
        {kind === "vendors" && input("socialUrl", "Social profile", "url")}
        {kind === "expenses" &&
          label(
            "Paid by organizer",
            <select
              name="paidByMembershipId"
              className={accountInputClass}
              value={payer}
              onChange={(event) => setPayer(event.target.value)}
            >
              <option value="">None</option>
              {choices.members.map((choice) => (
                <option key={choice.id} value={choice.id}>
                  {choice.label}
                </option>
              ))}
            </select>,
          )}
        {kind === "expenses" &&
          !payer &&
          input("paidByLabel", "External payer")}
        {kind === "expenses" &&
          select("paymentMethod", "Payment method", paymentMethods, "", true)}
        {(kind === "events" || kind === "vendors") &&
          input("venueName", "Venue", "text", false, location?.venueName)}
        {(kind === "events" || kind === "vendors") &&
          input("city", "City", "text", false, location?.city)}
      </div>
      {(kind === "events" || kind === "vendors") &&
        input(
          "addressLine1",
          "Street address",
          "text",
          false,
          location?.addressLine1,
        )}
      {kind === "vendors" &&
        relationship(
          "eventIds",
          "Associated events",
          data,
          choices.events,
          true,
        )}
      {label(
        kind === "events" || kind === "tasks" ? "Description" : "Notes",
        <textarea
          name={kind === "events" || kind === "tasks" ? "description" : "notes"}
          className={accountInputClass}
          rows={3}
          maxLength={2000}
          defaultValue={String(data.description ?? data.notes ?? "")}
        />,
      )}
      {kind === "events" && row && (
        <label className="flex items-start gap-2 text-sm">
          <input
            type="checkbox"
            checked={confirmGuestImpact}
            onChange={(event) => setConfirmGuestImpact(event.target.checked)}
          />
          Confirm changes that affect issued invitations
        </label>
      )}
      {kind === "expenses" && receiptEnabled && (
        <section className="rounded-lg border bg-background p-3">
          <h3 className="font-semibold">Private receipt</h3>
          <p className="mt-1 text-sm text-muted-foreground">
            Choose a JPEG, PNG or WebP image up to 8 MB. Only organizers can
            access it.
          </p>
          <label className="mt-3 block text-sm font-medium">
            Receipt image
            <input
              type="file"
              accept={imageTypes.join(",")}
              className={accountInputClass}
              disabled={busy || receiptPending}
              onChange={(event) => {
                setReceiptFile(event.target.files?.[0]);
                setReceiptError("");
              }}
            />
          </label>
          <button
            type="button"
            className={secondary + " mt-2"}
            disabled={!receiptFile || busy || receiptPending}
            onClick={() => void uploadReceipt()}
          >
            {receiptPending ? "Processing receipt…" : "Upload receipt"}
          </button>
          {receiptAsset && (
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <p role="status" className="text-sm">
                Receipt ready to attach when you save.
              </p>
              <button
                type="button"
                className={secondary}
                disabled={busy || receiptPending}
                onClick={() => setReceiptAsset(undefined)}
              >
                Remove selected receipt
              </button>
            </div>
          )}
          {receiptError && (
            <p className="mt-2 text-sm text-destructive" role="alert">
              {receiptError}
            </p>
          )}
        </section>
      )}
      {kind === "expenses" &&
        !receiptAsset &&
        typeof data.receiptAssetId === "string" && (
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" name="detachReceipt" />
            Detach private receipt
          </label>
        )}
      {formError && (
        <p role="alert" className="text-sm text-destructive">
          {formError}
        </p>
      )}
      <div className="flex flex-wrap justify-end gap-2 border-t pt-4">
        <button
          type="button"
          className={secondary}
          disabled={busy || receiptPending}
          onClick={onCancel}
        >
          Go back
        </button>
        <button className={primary} disabled={busy || receiptPending}>
          {busy
            ? "Saving…"
            : row
              ? "Save changes"
              : kind === "expenses"
                ? "Record expense"
                : "Save record"}
        </button>
      </div>
    </form>
  );
}
