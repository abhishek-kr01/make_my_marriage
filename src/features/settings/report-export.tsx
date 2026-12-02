"use client";

import { useState } from "react";
import { Download } from "lucide-react";
import { secondary } from "@/features/organizers/organizer-client";
import {
  familySides,
  invitationStates,
  rsvpStatuses,
} from "@/shared/contracts/guests";
import { paymentMethods, vendorStatuses } from "@/shared/contracts/planning";
import { titleCase } from "@/features/planning/planning-display";

const field = "field-control mt-1 block w-full rounded-md border bg-card px-2";
const reportFields = {
  guests: [
    "q",
    "eventId",
    "category",
    "familySide",
    "invitationState",
    "rsvpStatus",
  ],
  "confirmed-guests": ["eventId", "category", "familySide"],
  "rsvp-summary": ["eventId"],
  expenses: [
    "from",
    "to",
    "eventId",
    "vendorId",
    "category",
    "paymentMethod",
    "q",
  ],
  vendors: ["q", "category", "status", "eventId"],
} as const;
export type ReportKey = keyof typeof reportFields;
const labels: Record<string, string> = {
  q: "Search",
  eventId: "Event",
  vendorId: "Vendor",
  category: "Category",
  familySide: "Family side",
  invitationState: "Invitation state",
  rsvpStatus: "RSVP status",
  from: "From",
  to: "To",
  paymentMethod: "Payment method",
  status: "Status",
};
type Option = { id: string; name: string };
const titled = (values: readonly string[]) =>
  values.map((value) => ({ id: value, name: titleCase(value) }));

export function ReportExport({
  report,
  label,
  events,
  vendors,
}: {
  report: ReportKey;
  label: string;
  events: Option[];
  vendors: Option[];
}) {
  const [query, setQuery] = useState("");
  const choices: Record<string, Option[]> = {
    eventId: events,
    vendorId: vendors,
    familySide: titled(familySides),
    rsvpStatus: titled(rsvpStatuses),
    invitationState: titled(invitationStates),
    paymentMethod: titled(paymentMethods),
    status: titled(vendorStatuses),
  };
  return (
    <div className="min-w-0 space-y-2">
      <details className="w-full rounded-lg border bg-background/50 px-3">
        <summary className="min-h-11 cursor-pointer py-3 text-sm font-medium">
          Filter {label.toLowerCase()}
        </summary>
        <form
          className="grid gap-2 pb-3"
          onChange={(event) => {
            const params = new URLSearchParams();
            new FormData(event.currentTarget).forEach((value, key) => {
              if (typeof value === "string" && value.trim())
                params.set(key, value.trim());
            });
            setQuery(params.toString());
          }}
          onSubmit={(event) => event.preventDefault()}
        >
          {reportFields[report].map((key) => (
            <label key={key} className="block text-sm">
              {labels[key]}
              {choices[key] ? (
                <select name={key} className={field}>
                  <option value="">All</option>
                  {choices[key].map((row) => (
                    <option value={row.id} key={row.id}>
                      {row.name}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  name={key}
                  type={key === "from" || key === "to" ? "date" : "text"}
                  maxLength={key === "q" ? 100 : 80}
                  className={field}
                />
              )}
            </label>
          ))}
        </form>
      </details>
      <a
        className={secondary}
        href={`/api/v1/reports/${report}${query ? "?" + query : ""}`}
        download
      >
        <Download size={18} aria-hidden="true" /> Download CSV
        <span className="sr-only"> for {label}</span>
      </a>
    </div>
  );
}
