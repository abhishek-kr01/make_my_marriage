"use client";

import { useState, type FormEvent } from "react";
import { GuestDialog } from "@/features/guests/guest-dialog";
import { mediaRequest } from "@/features/media/media-client";
import { primary } from "@/features/organizers/organizer-client";

export function DeleteConfirmation({
  kind,
  close,
  accepted,
}: {
  kind: "account" | "wedding";
  close: () => void;
  accepted: () => void;
}) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const account = kind === "account";
  const confirmation = account ? "DELETE_ACCOUNT" : "DELETE_WEDDING";
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    if (form.get("confirmation") !== confirmation) {
      setError("Enter " + confirmation + " to confirm.");
      return;
    }
    setPending(true);
    setError("");
    try {
      await mediaRequest(
        account ? "/api/v1/users/me" : "/api/v1/weddings/current",
        "DELETE",
        {
          currentPassword: form.get("password"),
          confirmation,
        },
      );
      accepted();
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : "The deletion request could not be accepted.",
      );
    } finally {
      setPending(false);
    }
  }
  return (
    <GuestDialog
      title={account ? "Delete your account?" : "Delete this wedding?"}
      pending={pending}
      close={close}
    >
      <form className="space-y-4" onSubmit={submit}>
        <p className="text-sm">
          {account
            ? "Your sessions will end and your account will be scheduled for deletion. Shared wedding records are kept."
            : "Access to this workspace and its shared links will end immediately. Wedding data and photos will be scheduled for deletion."}
        </p>
        <label className="block text-sm font-medium">
          Current password
          <input
            name="password"
            type="password"
            autoComplete="current-password"
            required
            className="field-control mt-1 block w-full rounded-md border bg-card px-3"
          />
        </label>
        <label className="block text-sm font-medium">
          Type {confirmation}
          <input
            name="confirmation"
            autoComplete="off"
            required
            className="field-control mt-1 block w-full rounded-md border bg-card px-3"
          />
        </label>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <button className={primary} disabled={pending}>
          {pending
            ? "Submitting…"
            : account
              ? "Delete account"
              : "Delete wedding"}
        </button>
      </form>
    </GuestDialog>
  );
}
