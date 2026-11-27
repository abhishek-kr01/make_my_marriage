"use client";

import { ArrowRight, CalendarDays } from "lucide-react";
import { useState, type FormEvent } from "react";
import { weddingDatePatch } from "@/shared/contracts/wedding";
import { primaryAction } from "./onboarding-frame";
import { workspaceMutation } from "./workspace-request";

export function WeddingDateForm({ date }: { date?: string }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const value = new FormData(event.currentTarget).get("date");
    const result = weddingDatePatch.safeParse({ weddingDate: value || null });
    if (!result.success) {
      setError("Enter a valid wedding date.");
      return;
    }
    setPending(true);
    setError("");
    try {
      const response = await workspaceMutation(
        "/api/v1/weddings/current",
        "PATCH",
        result.data,
      );
      if (response.ok) {
        window.location.replace("/dashboard");
        return;
      }
      const body = await response.json().catch(() => null);
      setError(
        body?.error?.message ?? "We couldn’t save the date. Please try again.",
      );
    } catch {
      setError(
        "We couldn’t confirm the update. Reload the overview or try again.",
      );
    } finally {
      setPending(false);
    }
  }
  return (
    <details className="max-w-sm">
      <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-md text-sm font-semibold text-primary underline underline-offset-4">
        <CalendarDays size={17} aria-hidden="true" />{" "}
        {date ? "Change wedding date" : "Set wedding date"}
      </summary>
      <form onSubmit={save} className="space-y-3 rounded-lg border bg-card p-3">
        <label
          htmlFor="dashboard-wedding-date"
          className="block text-sm font-medium"
        >
          Wedding date
        </label>
        <input
          id="dashboard-wedding-date"
          name="date"
          type="date"
          defaultValue={date}
          required={!date}
          disabled={pending}
          className="min-h-11 w-full rounded-md border px-3"
        />
        {date && (
          <p className="text-sm text-muted-foreground">
            Clear the date field to remove your wedding date.
          </p>
        )}
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <button type="submit" disabled={pending} className={primaryAction}>
          {pending ? "Saving…" : "Save wedding date"}
          <ArrowRight aria-hidden="true" size={16} />
        </button>
      </form>
    </details>
  );
}
