"use client";

import { useState, type FormEvent } from "react";
import { mediaRequest } from "@/features/media/media-client";
import { primary } from "@/features/organizers/organizer-client";

const field = "field-control mt-1 block w-full rounded-md border bg-card px-3";

export function ReportForm({ organizer }: { organizer: boolean }) {
  const [pending, setPending] = useState(false);
  const [feedback, setFeedback] = useState<{
    sent?: boolean;
    error?: string;
  }>();
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    setFeedback(undefined);
    setPending(true);
    try {
      await mediaRequest(
        organizer ? "/api/v1/abuse-reports" : "/api/v1/public/abuse-reports",
        "POST",
        {
          category: data.get("category"),
          description: data.get("description"),
          contactEmail: String(data.get("email") ?? "").trim() || undefined,
        },
        !organizer,
      );
      form.reset();
      setFeedback({ sent: true });
    } catch (error) {
      setFeedback({
        error:
          error instanceof Error
            ? error.message
            : "Unable to submit this report.",
      });
    } finally {
      setPending(false);
    }
  }
  return (
    <form className="workspace-card space-y-4" onSubmit={submit}>
      <h2 className="card-title">Report abuse or a privacy concern</h2>
      <label className="block text-sm font-medium">
        Category
        <select name="category" className={field}>
          <option value="PRIVACY">Privacy concern</option>
          <option value="UNWANTED_PHOTO">Unwanted photograph</option>
          <option value="SPAM">Spam</option>
          <option value="OTHER">Other</option>
        </select>
      </label>
      <label className="block text-sm font-medium">
        What happened?
        <textarea
          name="description"
          rows={4}
          required
          maxLength={2000}
          className={field}
        />
      </label>
      <label className="block text-sm font-medium">
        Contact email (optional)
        <input type="email" name="email" maxLength={254} className={field} />
      </label>
      {feedback?.sent && (
        <p role="status" className="text-sm text-primary">
          Report received.
        </p>
      )}
      {feedback?.error && (
        <p role="alert" className="text-sm text-destructive">
          {feedback.error}
        </p>
      )}
      <button className={primary} disabled={pending}>
        {pending ? "Submitting…" : "Submit report"}
      </button>
    </form>
  );
}
