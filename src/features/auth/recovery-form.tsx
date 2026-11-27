"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { AuthHeading } from "./auth-entry";
import { accountInputClass, PasswordInput } from "./auth-fields";
import {
  maximumPasswordLength,
  minimumPasswordLength,
  passwordLengthHint,
} from "@/shared/contracts/password-policy";

const actionClass =
  "inline-flex min-h-12 w-full cursor-pointer items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary-hover disabled:cursor-wait disabled:opacity-60 lg:min-h-11";

function BackToSignIn() {
  return (
    <p className="text-center text-sm">
      <Link
        href="/login"
        className="rounded font-semibold text-primary hover:underline"
      >
        Back to sign in
      </Link>
    </p>
  );
}

function recoveryRequest(path: string, body: Record<string, string>) {
  return fetch(`/api/v1/auth/${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

async function recoveryError(response: Response) {
  const body = await response.json().catch(() => null);
  return typeof body?.error?.message === "string"
    ? body.error.message
    : "Please try again.";
}

export function ForgotPasswordForm() {
  const [accepted, setAccepted] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [invalid, setInvalid] = useState(false);
  const [retrySeconds, setRetrySeconds] = useState(0);

  useEffect(() => {
    if (retrySeconds <= 0) return;
    const timer = window.setTimeout(
      () => setRetrySeconds(retrySeconds - 1),
      1000,
    );
    return () => window.clearTimeout(timer);
  }, [retrySeconds]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || retrySeconds > 0) return;
    const form = event.currentTarget;
    const email = String(new FormData(form).get("email") ?? "").trim();
    const invalidEmail = !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
    setInvalid(invalidEmail);
    if (invalidEmail) {
      setError("Enter a valid email address.");
      form.querySelector("input")?.focus();
      return;
    }
    setPending(true);
    setError("");
    try {
      const response = await recoveryRequest("forgot-password", { email });
      if (response.ok) {
        const { data } = await response.json();
        if (data?.accepted === true) setAccepted(true);
        else setError("Please try again.");
      } else if (response.status === 429) {
        const seconds = Number(response.headers.get("Retry-After"));
        if (Number.isSafeInteger(seconds) && seconds > 0)
          setRetrySeconds(seconds);
        else setError(await recoveryError(response));
      } else setError(await recoveryError(response));
    } catch {
      setError("We couldn’t send your request. Please try again.");
    } finally {
      setPending(false);
    }
  }

  if (accepted) {
    return (
      <>
        <div
          aria-hidden="true"
          className="grid size-12 place-items-center rounded-full bg-primary-tint text-primary"
        >
          <svg
            viewBox="0 0 24 24"
            className="size-6"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <rect x="2" y="4" width="20" height="16" rx="2" />
            <path d="m2 7 8.97 5.7a1.94 1.94 0 0 0 2.06 0L22 7" />
          </svg>
        </div>
        <div role="status">
          <AuthHeading
            title="Check your inbox"
            description="If an account is eligible, we’ll send a password reset link."
          />
        </div>
        <Link className={actionClass} href="/login">
          Back to sign in
        </Link>
      </>
    );
  }

  return (
    <>
      <AuthHeading
        title="Forgot your password?"
        description="Enter the email address you use to sign in. We’ll send you a link to reset your password."
      />
      <form method="post" noValidate onSubmit={submit} className="space-y-4">
        {retrySeconds > 0 && (
          <div
            role="alert"
            className="space-y-1 rounded-md border border-destructive/20 bg-primary-tint p-3 text-sm"
          >
            <p className="font-semibold text-destructive">
              Too many reset requests
            </p>
            <p>Please wait before requesting another reset link.</p>
          </div>
        )}
        <div>
          <label htmlFor="recovery-email" className="text-sm font-medium">
            Email address
          </label>
          <input
            id="recovery-email"
            name="email"
            type="email"
            autoComplete="email"
            placeholder="aarav@example.in"
            maxLength={254}
            required
            disabled={pending}
            aria-invalid={invalid || undefined}
            aria-describedby={invalid ? "recovery-email-error" : undefined}
            className={accountInputClass}
          />
          {error && (
            <p
              role="alert"
              id="recovery-email-error"
              className="mt-2 text-sm text-destructive"
            >
              {error}
            </p>
          )}
        </div>
        <button
          type="submit"
          className={actionClass}
          disabled={pending || retrySeconds > 0}
        >
          {pending
            ? "Sending…"
            : retrySeconds > 0
              ? `Retry in ${retrySeconds}s`
              : "Send reset link"}
        </button>
      </form>
      <BackToSignIn />
    </>
  );
}

type LinkState =
  | { kind: "checking" | "invalid" | "unavailable" | "updated" }
  | { kind: "valid"; token: string };

export function ResetPasswordForm() {
  const [link, setLink] = useState<LinkState>({ kind: "checking" });
  const [attempt, setAttempt] = useState(0);
  const [pending, setPending] = useState(false);
  const [invalid, setInvalid] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    async function validateLink(): Promise<LinkState> {
      const token = new URLSearchParams(window.location.hash.slice(1)).get(
        "token",
      );
      if (!token || !/^[A-Za-z0-9_-]{43}$/.test(token))
        return { kind: "invalid" };
      try {
        const response = await recoveryRequest("reset-password/check", {
          token,
        });
        if (response.status === 404) return { kind: "invalid" };
        if (response.ok) return { kind: "valid", token };
      } catch {
        // Keep the link available so the organizer can retry a temporary failure.
      }
      return { kind: "unavailable" };
    }
    void validateLink().then((next) => {
      if (active) setLink(next);
    });
    return () => {
      active = false;
    };
  }, [attempt]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || link.kind !== "valid") return;
    const form = event.currentTarget;
    const newPassword = String(new FormData(form).get("newPassword") ?? "");
    const length = Array.from(newPassword).length;
    const invalidPassword =
      length < minimumPasswordLength || length > maximumPasswordLength;
    setInvalid(invalidPassword);
    if (invalidPassword) {
      setError(passwordLengthHint);
      form.querySelector("input")?.focus();
      return;
    }
    setPending(true);
    setError("");
    try {
      const response = await recoveryRequest("reset-password", {
        token: link.token,
        newPassword,
      });
      if (response.ok) {
        window.history.replaceState(
          window.history.state,
          "",
          window.location.pathname + window.location.search,
        );
        setLink({ kind: "updated" });
      } else if (response.status === 404) setLink({ kind: "invalid" });
      else setError(await recoveryError(response));
    } catch {
      setError("We couldn’t submit the reset. Please try again.");
    } finally {
      setPending(false);
    }
  }

  if (link.kind === "updated") {
    return (
      <>
        <div role="status">
          <AuthHeading
            title="Password updated"
            description="Your password has been changed and existing sessions have been signed out. Sign in with your new password to continue."
          />
        </div>
        <Link href="/login" className={actionClass}>
          Log in
        </Link>
      </>
    );
  }

  if (link.kind === "invalid") {
    return (
      <>
        <AuthHeading
          title="This reset link is no longer valid"
          description="Password reset links expire for your security or after they have been used. Request a fresh link to continue."
        />
        <Link href="/forgot-password" className={actionClass}>
          Request a new link
        </Link>
        <BackToSignIn />
      </>
    );
  }

  return (
    <>
      <AuthHeading
        title="Set a new password"
        description="Choose a new password for your organizer account. Changing it signs out other active sessions."
      />
      {link.kind === "checking" && (
        <p role="status" className="text-sm text-muted-foreground">
          Checking your reset link…
        </p>
      )}
      {link.kind === "unavailable" && (
        <>
          <p role="alert" className="text-sm text-destructive">
            We couldn’t check your reset link. Please try again.
          </p>
          <button
            type="button"
            className={actionClass}
            onClick={() => {
              setLink({ kind: "checking" });
              setAttempt((value) => value + 1);
            }}
          >
            Try again
          </button>
        </>
      )}
      {link.kind === "valid" && (
        <form method="post" noValidate onSubmit={submit} className="space-y-4">
          <fieldset disabled={pending} className="space-y-4">
            <div>
              <label htmlFor="new-password" className="text-sm font-medium">
                New password
              </label>
              <PasswordInput
                id="new-password"
                name="newPassword"
                autoComplete="new-password"
                placeholder={`Enter at least ${minimumPasswordLength} characters`}
                minLength={minimumPasswordLength}
                maxLength={maximumPasswordLength * 2}
                required
                aria-invalid={invalid || undefined}
                aria-describedby={
                  invalid ? "new-password-error" : "new-password-hint"
                }
              />
              {!invalid && (
                <p
                  id="new-password-hint"
                  className="mt-2 text-sm text-muted-foreground"
                >
                  {passwordLengthHint} Spaces are welcome.
                </p>
              )}
              {error && (
                <p
                  role="alert"
                  id="new-password-error"
                  className="mt-2 text-sm text-destructive"
                >
                  {error}
                </p>
              )}
            </div>
            <button type="submit" className={actionClass}>
              {pending ? "Resetting…" : "Reset password"}
            </button>
          </fieldset>
        </form>
      )}
      <BackToSignIn />
    </>
  );
}
