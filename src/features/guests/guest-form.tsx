"use client";
import type { FormEvent } from "react";
import { accountInputClass } from "@/features/auth/auth-fields";
import { primary, secondary } from "@/features/organizers/organizer-client";
import { familySides, type GuestDto } from "@/shared/contracts/guests";
import type { EventDTO } from "@/shared/contracts/planning";
import { titleCase } from "@/features/planning/planning-display";
export function GuestForm({
  row,
  events,
  defaultAllowance,
  pending,
  save,
  close,
  changed,
}: {
  row?: GuestDto;
  events: EventDTO[];
  defaultAllowance: number;
  pending: boolean;
  save: (value: Record<string, unknown>) => void;
  close: () => void;
  changed: () => void;
}) {
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const values: Record<string, unknown> = {
      name: String(form.get("name")).trim(),
      familySide: form.get("familySide"),
      invitedEventIds: form.getAll("invitedEventIds"),
    };
    const allowance = form.get("maxAdditionalGuests");
    if (allowance) values.maxAdditionalGuests = Number(allowance);
    for (const key of [
      "email",
      "phone",
      "category",
      "notes",
      "invitationMessage",
    ]) {
      const value = String(form.get(key) ?? "").trim();
      if (value || row) values[key] = value || null;
    }
    if (row) {
      values.expectedRevision = row.revision;
      values.confirmEventChange = form.has("confirmEventChange");
    }
    save(values);
  }
  return (
    <form className="space-y-4" onSubmit={submit} onChange={changed}>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-sm font-semibold sm:col-span-2">
          Guest or group name
          <input
            className={accountInputClass}
            name="name"
            maxLength={120}
            defaultValue={row?.name}
            required
          />
        </label>
        <label className="block text-sm font-semibold">
          Email address{" "}
          <span className="font-normal text-muted-foreground">(optional)</span>
          <input
            className={accountInputClass}
            type="email"
            name="email"
            maxLength={254}
            defaultValue={row?.email}
          />
        </label>
        <label className="block text-sm font-semibold">
          Phone number{" "}
          <span className="font-normal text-muted-foreground">(optional)</span>
          <input
            className={accountInputClass}
            type="tel"
            name="phone"
            maxLength={40}
            defaultValue={row?.phone}
          />
        </label>
      </div>
      <details open={row ? true : undefined} className="rounded-md border p-3">
        <summary className="cursor-pointer py-2 text-sm font-semibold">
          Additional details
        </summary>
        <div className="mt-3 space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-sm font-semibold">
              Category
              <input
                className={accountInputClass}
                name="category"
                maxLength={80}
                defaultValue={row?.category}
              />
            </label>
            <label className="block text-sm font-semibold">
              Family side
              <select
                name="familySide"
                className={accountInputClass}
                defaultValue={row?.familySide ?? "UNSPECIFIED"}
              >
                {familySides.map((value) => (
                  <option value={value} key={value}>
                    {titleCase(value)}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-sm font-semibold">
              Maximum additional guests
              <input
                name="maxAdditionalGuests"
                type="number"
                min={0}
                max={50}
                required={Boolean(row)}
                defaultValue={row?.maxAdditionalGuests ?? defaultAllowance}
                className={accountInputClass}
              />
            </label>
          </div>
          <fieldset className="space-y-2 rounded-md border p-3">
            <legend className="px-1 text-sm font-semibold">
              Assigned events
            </legend>
            {events.length ? (
              events.map((event) => (
                <label
                  key={event.id}
                  className="flex min-h-10 items-center gap-2 text-sm"
                >
                  <input
                    type="checkbox"
                    name="invitedEventIds"
                    value={event.id}
                    defaultChecked={row?.invitedEventIds.includes(event.id)}
                  />
                  <span className="break-words">
                    {event.name} · {titleCase(event.status)} ·{" "}
                    {titleCase(event.visibility)}
                  </span>
                </label>
              ))
            ) : (
              <p className="text-sm text-muted-foreground">
                Add an event before issuing an invitation.
              </p>
            )}
          </fieldset>
          {row?.rsvp.status === "ACCEPTED" && (
            <label className="flex min-h-11 items-center gap-2 text-sm">
              <input type="checkbox" name="confirmEventChange" />
              Confirm any changes to the events for this accepted response
            </label>
          )}
          <label className="block text-sm font-semibold">
            Personal invitation message
            <textarea
              name="invitationMessage"
              maxLength={2000}
              rows={3}
              defaultValue={row?.invitationMessage}
              className={accountInputClass}
            />
            <span className="text-xs font-normal text-muted-foreground">
              Shown to this guest group on its invitation.
            </span>
          </label>
          <label className="block text-sm font-semibold">
            Private organizer notes
            <textarea
              name="notes"
              maxLength={2000}
              rows={3}
              defaultValue={row?.notes}
              className={accountInputClass}
            />
          </label>
        </div>
      </details>
      <div className="flex flex-wrap justify-end gap-2 border-t pt-4">
        <button
          type="button"
          disabled={pending}
          className={secondary}
          onClick={close}
        >
          Go back
        </button>
        <button className={primary} disabled={pending}>
          {pending ? "Saving…" : row ? "Save guest" : "Add guest"}
        </button>
      </div>
    </form>
  );
}
