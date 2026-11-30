"use client";
/* eslint-disable @next/next/no-img-element -- A private signed profile image must go directly to storage. */

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { mediaRequest, uploadImage } from "@/features/media/media-client";
import { primary, secondary } from "@/features/organizers/organizer-client";
import { WorkspacePageHeader } from "@/features/weddings/workspace-page-header";
import type { ProfileDTO } from "@/shared/contracts/auth-input";
import { initials } from "@/shared/contracts/wedding-date";
import { DeleteConfirmation } from "./delete-confirmation";

const inputClass =
  "field-control mt-1 block w-full rounded-md border bg-card px-3";

export function AccountSettings({
  profile,
  storageEnabled,
}: {
  profile: ProfileDTO;
  storageEnabled: boolean;
}) {
  const router = useRouter();
  const [account, setAccount] = useState(profile);
  const [pending, setPending] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [confirm, setConfirm] = useState(false);

  async function act(section: string, work: () => Promise<void>) {
    if (pending) return;
    setPending(section);
    setError("");
    setNotice("");
    try {
      await work();
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : "Unable to save this change.",
      );
    } finally {
      setPending("");
    }
  }
  async function updateProfile(data: Record<string, unknown>) {
    const result = await mediaRequest<{ data: ProfileDTO }>(
      "/api/v1/users/me",
      "PATCH",
      data,
    );
    setAccount(result.data);
    setNotice("Profile saved.");
    router.refresh();
  }
  function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    void act("profile", async () => {
      const file = fields.get("photo");
      const profileAssetId =
        file instanceof File && file.size
          ? await uploadImage(file, { purpose: "PROFILE" })
          : undefined;
      await updateProfile({ name: fields.get("name"), profileAssetId });
      if (profileAssetId) {
        const photo = form.elements.namedItem("photo");
        if (photo instanceof HTMLInputElement) photo.value = "";
      }
    });
  }
  function savePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    void act("password", async () => {
      if (fields.get("new") !== fields.get("confirm"))
        throw new Error("The new passwords do not match.");
      await mediaRequest("/api/v1/auth/change-password", "POST", {
        currentPassword: fields.get("current"),
        newPassword: fields.get("new"),
      });
      router.replace("/login");
      router.refresh();
    });
  }
  return (
    <div className="workspace-page max-w-3xl">
      <WorkspacePageHeader
        title="My profile"
        description="Manage your name, photograph, password, and account."
      />
      {notice && (
        <p role="status" className="text-sm text-primary">
          {notice}
        </p>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <section className="workspace-card space-y-4">
        <h2 className="section-title">Personal information</h2>
        <form className="space-y-4" onSubmit={saveProfile}>
          <div className="flex flex-wrap items-center gap-3">
            {account.profileImageUrl ? (
              <img
                src={account.profileImageUrl}
                width={56}
                height={56}
                alt=""
                className="size-14 rounded-full object-cover"
              />
            ) : (
              <span
                className="grid size-14 shrink-0 place-items-center rounded-full bg-primary-tint font-semibold text-primary"
                aria-hidden="true"
              >
                {initials(account.name)}
              </span>
            )}
            <label className="block min-w-0 max-w-full text-sm font-medium">
              Profile photograph
              <input
                type="file"
                name="photo"
                accept="image/jpeg,image/png,image/webp"
                disabled={!storageEnabled || !!pending}
                className={inputClass}
              />
            </label>
          </div>
          {account.profileAssetId && (
            <button
              type="button"
              className={secondary}
              disabled={!!pending}
              onClick={() =>
                void act("profile", () =>
                  updateProfile({ profileAssetId: null }),
                )
              }
            >
              Remove photograph
            </button>
          )}
          <label className="block text-sm font-medium">
            Full name
            <input
              name="name"
              autoComplete="name"
              required
              maxLength={100}
              defaultValue={account.name}
              className={inputClass}
            />
          </label>
          <label className="block text-sm font-medium">
            Email address
            <input value={account.email} readOnly className={inputClass} />
          </label>
          <button className={primary} disabled={!!pending}>
            {pending === "profile" ? "Saving…" : "Save profile"}
          </button>
        </form>
      </section>
      <section className="workspace-card space-y-4">
        <h2 className="section-title">Change password</h2>
        <p className="text-sm text-muted-foreground">
          After saving, sign in again with your new password.
        </p>
        <form className="space-y-4" onSubmit={savePassword}>
          <label className="block text-sm font-medium">
            Current password
            <input
              name="current"
              type="password"
              required
              autoComplete="current-password"
              className={inputClass}
            />
          </label>
          <label className="block text-sm font-medium">
            New password
            <input
              name="new"
              type="password"
              required
              minLength={8}
              maxLength={256}
              autoComplete="new-password"
              className={inputClass}
            />
          </label>
          <label className="block text-sm font-medium">
            Confirm new password
            <input
              name="confirm"
              type="password"
              required
              autoComplete="new-password"
              className={inputClass}
            />
          </label>
          <button className={primary} disabled={!!pending}>
            {pending === "password" ? "Changing…" : "Change password"}
          </button>
        </form>
      </section>
      <section className="workspace-card space-y-3">
        <h2 className="section-title">Delete account</h2>
        <p className="text-sm text-muted-foreground">
          An open wedding needs at least one active Admin before an account can
          be deleted.
        </p>
        <button
          type="button"
          className={secondary}
          disabled={!!pending}
          onClick={() => setConfirm(true)}
        >
          Request account deletion
        </button>
      </section>
      {confirm && (
        <DeleteConfirmation
          kind="account"
          close={() => setConfirm(false)}
          accepted={() => {
            router.replace("/");
            router.refresh();
          }}
        />
      )}
    </div>
  );
}
