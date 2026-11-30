"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { Mail, ShieldCheck } from "lucide-react";
import { AuthHeading } from "@/features/auth/auth-entry";
import { accountInputClass, PasswordInput } from "@/features/auth/auth-fields";
import {
  restoreSession,
  signOutSession,
} from "@/features/auth/session-controls";
import { clearRefreshAttempt } from "@/features/auth/session-lock";
import type { MeDTO } from "@/shared/contracts/account-dto";
import type { OrganizerInvitePreview } from "@/shared/contracts/organizers";
import {
  maximumPasswordLength,
  minimumPasswordLength,
  passwordLengthHint,
} from "@/shared/contracts/password-policy";
import {
  organizerApi,
  organizerDate,
  organizerRequest,
  OrganizerRequestError,
  primary,
  roleDetail,
  roleLabel,
  secondary,
} from "./organizer-client";

type Step =
  "landing" | "new" | "sign-in" | "claim" | "confirm" | "conflict" | "held";
type Preview =
  | { kind: "loading" | "invalid" | "error" }
  | { kind: "ready"; token: string; data: OrganizerInvitePreview };

export function InvitationEntry() {
  const [preview, setPreview] = useState<Preview>({ kind: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [step, setStep] = useState<Step>("landing");
  const [account, setAccount] = useState<MeDTO | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    async function open() {
      const token = new URLSearchParams(window.location.hash.slice(1)).get(
        "token",
      );
      if (!token || !/^[A-Za-z0-9_-]{43}$/.test(token)) {
        if (active) setPreview({ kind: "invalid" });
        return;
      }
      try {
        const [{ data }, signedIn] = await Promise.all([
          organizerRequest<{ data: OrganizerInvitePreview }>(
            "/api/v1/public/organizer-invitations/preview",
            "POST",
            { token },
          ),
          restoreSession(),
        ]);
        if (!active) return;
        setAccount(signedIn);
        setPreview({ kind: "ready", token, data });
      } catch (failure) {
        if (active)
          setPreview({
            kind:
              failure instanceof OrganizerRequestError &&
              failure.code === "INVITATION_UNAVAILABLE"
                ? "invalid"
                : "error",
          });
      }
    }
    void open();
    return () => {
      active = false;
    };
  }, [attempt]);

  function go(next: Step) {
    setError("");
    setStep(next);
  }

  if (preview.kind === "loading")
    return (
      <p role="status" className="text-muted-foreground">
        Checking your invitation…
      </p>
    );
  if (preview.kind === "error")
    return (
      <div className="space-y-4">
        <AuthHeading
          title="We couldn’t load the invitation"
          description="Check your connection and try again."
        />
        <button
          className={secondary}
          onClick={() => {
            setPreview({ kind: "loading" });
            setAttempt(attempt + 1);
          }}
        >
          Try again
        </button>
      </div>
    );
  if (preview.kind !== "ready")
    return (
      <div className="space-y-4">
        <AuthHeading
          title="This invitation is unavailable"
          description="If you already joined, open your workspace. For an expired, cancelled, or replaced link, ask a wedding Admin for a new one."
        />
        <Link className={secondary} href="/dashboard">
          Open workspace
        </Link>
      </div>
    );
  const { data, token } = preview;
  const mismatch =
    account && account.user.email.toLowerCase() !== data.recipientEmail;
  const conflict = step === "conflict" || step === "held";

  async function run(action: () => Promise<void>) {
    setError("");
    setPending(true);
    try {
      await action();
    } catch (failure) {
      if (failure instanceof OrganizerRequestError) {
        if (failure.code === "INVITATION_UNAVAILABLE")
          setPreview({ kind: "invalid" });
        else if (
          failure.code === "OWNERSHIP_CONFLICT" ||
          failure.code === "ACTIVE_WEDDING_EXISTS"
        ) {
          go(failure.code === "OWNERSHIP_CONFLICT" ? "held" : "conflict");
          setError(failure.message);
        } else if (failure.code === "INVITATION_SIGN_IN_REQUIRED") {
          go("sign-in");
          setError(failure.message);
        } else if (failure.code === "INVITATION_CREDENTIALS_REQUIRED") {
          go("claim");
          setError(failure.message);
        } else if (failure.code === "INVITATION_NAME_REQUIRED") {
          go("new");
          setError(failure.message);
        } else if (failure.code === "ACCOUNT_MISMATCH") {
          setAccount(await restoreSession().catch(() => null));
          setError(failure.message);
        } else setError(failure.message);
      } else
        setError(
          "We couldn’t complete the request. Check your connection and try again.",
        );
    } finally {
      setPending(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = new FormData(event.currentTarget);
    void run(async () => {
      const current = await restoreSession();
      setAccount(current);
      if (current && current.user.email.toLowerCase() !== data.recipientEmail)
        return;
      if (step === "sign-in") {
        const result = await organizerRequest<{ data: MeDTO }>(
          "/api/v1/auth/login",
          "POST",
          { email: data.recipientEmail, password: form.get("password") },
        );
        clearRefreshAttempt();
        setAccount(result.data);
        go("confirm");
        return;
      }
      await organizerRequest(organizerApi + "/invitations/accept", "POST", {
        token,
        ...(step === "new" ? { name: form.get("name") } : {}),
        ...(step === "new" || step === "claim"
          ? { newPassword: form.get("password") }
          : {}),
      });
      clearRefreshAttempt();
      window.location.replace("/dashboard");
    });
  }

  const title = {
    landing: "You’re invited to plan together",
    new: "Create your organizer account",
    "sign-in": "Sign in to accept",
    claim: "Secure your organizer account",
    confirm: "Confirm your invitation",
    conflict: "We can’t connect this account",
    held: "Workspace access is on hold",
  }[step];
  return (
    <div className="space-y-5">
      <AuthHeading
        title={title}
        description={
          step === "claim"
            ? "Use your invitation to verify your email and set a fresh password."
            : step === "held"
              ? "Support can help you resolve access after verifying account ownership."
              : step === "conflict"
                ? "This invitation can’t be used while another membership occupies your account’s wedding slot."
                : step === "new"
                  ? "Create an account with the invited email to join the wedding workspace."
                  : step === "sign-in"
                    ? "Use the password for the account shown below."
                    : "Join your wedding planning team on Make My Marriage."
        }
      />
      {!conflict && (
        <section
          className="space-y-2 rounded-xl border bg-card p-4"
          aria-label="Invitation details"
        >
          <p className="flex items-center gap-2 text-sm font-medium text-primary">
            <Mail size={16} aria-hidden="true" /> Wedding invitation
          </p>
          <h2 className="break-words font-editorial text-2xl">
            {data.weddingTitle}
          </h2>
          <dl className="text-sm">
            {(step === "landing" || step === "confirm" || mismatch) && (
              <>
                <dt className="sr-only">Invited email</dt>
                <dd className="wrap-anywhere text-muted-foreground">
                  {data.recipientEmail}
                </dd>
              </>
            )}
            <dt className="sr-only">Role</dt>
            <dd className="font-semibold text-primary">
              {roleLabel(data.role)}
            </dd>
            <dt className="sr-only">Expires</dt>
            <dd className="text-muted-foreground">
              Expires{" "}
              <time dateTime={data.expiresAt}>
                {organizerDate(data.expiresAt)}
              </time>
            </dd>
          </dl>
          <p className="text-sm text-muted-foreground">
            {roleDetail(data.role)}
          </p>
        </section>
      )}
      {error && (
        <p
          role="alert"
          className="rounded-lg border border-destructive/30 bg-card p-3 text-sm text-destructive"
        >
          {error}
        </p>
      )}
      {conflict ? (
        <div className="flex flex-wrap gap-2">
          {step === "conflict" && (
            <Link className={secondary} href="/dashboard">
              Open workspace
            </Link>
          )}
          <Link className={secondary} href="/support">
            Get help with access
          </Link>
        </div>
      ) : mismatch ? (
        <div className="space-y-3">
          <p className="text-sm">
            You’re signed in with a different email. Switch accounts to
            continue.
          </p>
          <button
            className={primary}
            disabled={pending}
            onClick={() =>
              void run(async () => {
                await signOutSession();
                setAccount(null);
                go("landing");
              })
            }
          >
            {pending ? "Signing out…" : "Sign out and switch accounts"}
          </button>
        </div>
      ) : step === "landing" && account ? (
        <button className={primary + " w-full"} onClick={() => go("confirm")}>
          Continue
        </button>
      ) : step === "landing" ? (
        <div className="grid gap-2">
          <button className={primary} onClick={() => go("new")}>
            Create an account
          </button>
          <button className={secondary} onClick={() => go("sign-in")}>
            Sign in to an existing account
          </button>
        </div>
      ) : (
        <form className="space-y-4" onSubmit={submit} key={step}>
          {step === "new" && (
            <label className="block text-sm font-semibold">
              Full name
              <input
                className={accountInputClass}
                name="name"
                autoComplete="name"
                maxLength={100}
                required
              />
            </label>
          )}
          {step !== "confirm" && (
            <div>
              <label
                htmlFor="invitation-email"
                className="block text-sm font-semibold"
              >
                Invited email
              </label>
              <input
                id="invitation-email"
                className={accountInputClass + " mb-3"}
                type="email"
                autoComplete="username"
                value={data.recipientEmail}
                readOnly
              />
              <label
                htmlFor="invitation-password"
                className="block text-sm font-semibold"
              >
                {step === "sign-in" ? "Password" : "New password"}
              </label>
              <PasswordInput
                id="invitation-password"
                name="password"
                autoComplete={
                  step === "sign-in" ? "current-password" : "new-password"
                }
                minLength={
                  step === "sign-in" ? undefined : minimumPasswordLength
                }
                maxLength={maximumPasswordLength * 2}
                required
              />
            </div>
          )}
          {(step === "claim" || step === "new") && (
            <p className="flex items-start gap-2 text-sm text-muted-foreground">
              <ShieldCheck
                aria-hidden="true"
                size={18}
                className="shrink-0 text-primary"
              />
              {passwordLengthHint}{" "}
              {step === "claim"
                ? "This signs out other sessions on the account."
                : "Your invitation verifies your email."}
            </p>
          )}
          <button className={primary + " w-full"} disabled={pending}>
            {pending
              ? "Please wait…"
              : step === "sign-in"
                ? "Sign in"
                : step === "new"
                  ? "Create account and accept"
                  : step === "claim"
                    ? "Verify email and accept"
                    : "Accept invitation"}
          </button>
          {step === "sign-in" && (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
              <button
                type="button"
                className="min-h-11 cursor-pointer text-primary underline"
                disabled={pending}
                onClick={() => go("claim")}
              >
                Verify an unverified account
              </button>
              <Link
                className="inline-flex min-h-11 items-center text-primary underline"
                href="/forgot-password"
              >
                Forgot password?
              </Link>
            </div>
          )}
          <button
            className={secondary + " w-full"}
            type="button"
            disabled={pending}
            onClick={() => go("landing")}
          >
            Back
          </button>
        </form>
      )}
    </div>
  );
}
