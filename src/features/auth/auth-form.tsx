"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { accountInputClass, PasswordInput } from "./auth-fields";
import { clearRefreshAttempt } from "./session-lock";
import {
  maximumPasswordLength,
  minimumPasswordLength,
  passwordLengthHint,
} from "@/shared/contracts/password-policy";

const recoveryLinkClass =
  "rounded text-sm font-semibold text-primary underline underline-offset-2";

export function AuthForm({ mode }: { mode: "signup" | "login" }) {
  const isSignup = mode === "signup";
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);
  const [conflict, setConflict] = useState(false);
  const [networkFailure, setNetworkFailure] = useState(false);
  const [errors, setErrors] = useState({ name: "", email: "", password: "" });

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setConflict(false);
    setNetworkFailure(false);
    const form = event.currentTarget;
    const fields = new FormData(form);
    const email = String(fields.get("email") ?? "").trim();
    const passwordLength = Array.from(
      String(fields.get("password") ?? ""),
    ).length;
    const problems = {
      name:
        isSignup && !String(fields.get("name") ?? "").trim()
          ? "Enter your name."
          : "",
      email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
        ? ""
        : "Enter a valid email address.",
      password: !passwordLength
        ? "Enter your password."
        : isSignup &&
            (passwordLength < minimumPasswordLength ||
              passwordLength > maximumPasswordLength)
          ? passwordLengthHint
          : "",
    };
    setErrors(problems);
    const invalidField = Object.entries(problems).find(
      ([, problem]) => problem,
    )?.[0];
    if (invalidField) {
      setMessage(
        isSignup
          ? "Check the highlighted fields and try again."
          : "Please enter a valid email address and password.",
      );
      form.querySelector<HTMLInputElement>(`#${invalidField}`)?.focus();
      return;
    }
    setPending(true);
    setMessage("");
    try {
      const response = await fetch(`/api/v1/auth/${mode}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(Object.fromEntries(fields)),
      });
      const body = await response.json();
      if (response.ok && body.data?.user) {
        clearRefreshAttempt();
        window.location.replace(
          body.data.membership ? "/dashboard" : "/welcome",
        );
        return;
      }
      if (isSignup && response.status === 409) {
        setConflict(true);
        setMessage(
          "We couldn’t create an account with these details. Try signing in or recovering your password.",
        );
      } else setMessage(body.error?.message ?? "Please try again.");
    } catch {
      setNetworkFailure(true);
      setMessage("We couldn’t reach the account service. Please try again.");
    }
    setPending(false);
  }

  return (
    <>
      <form method="post" noValidate onSubmit={submit}>
        {message && (
          <div
            role="alert"
            className="mb-4 flex items-start gap-2 rounded-md border border-destructive/20 bg-primary-tint p-3 text-sm text-destructive"
          >
            <svg
              aria-hidden="true"
              className="mt-0.5 size-4 shrink-0"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <circle cx="12" cy="12" r="10" />
              <path d="M12 7v6m0 4h.01" strokeLinecap="round" />
            </svg>
            <div className="space-y-2">
              <p>{message}</p>
              {conflict && (
                <div className="flex flex-wrap gap-x-4">
                  <Link href="/login" className={recoveryLinkClass}>
                    Log in
                  </Link>
                  <Link href="/forgot-password" className={recoveryLinkClass}>
                    Forgot password?
                  </Link>
                </div>
              )}
            </div>
          </div>
        )}
        <fieldset disabled={pending} className="grid min-w-0 gap-4">
          {isSignup && (
            <div>
              <label htmlFor="name" className="text-sm font-medium">
                Full name
              </label>
              <input
                id="name"
                name="name"
                autoComplete="name"
                required
                maxLength={100}
                placeholder="Your name"
                aria-invalid={Boolean(errors.name) || undefined}
                aria-describedby={errors.name ? "name-error" : undefined}
                className={accountInputClass}
              />
              {errors.name && (
                <p id="name-error" className="mt-1 text-sm text-destructive">
                  {errors.name}
                </p>
              )}
            </div>
          )}
          <div>
            <label htmlFor="email" className="text-sm font-medium">
              Email address
            </label>
            <input
              id="email"
              name="email"
              type="email"
              autoComplete="username"
              required
              maxLength={254}
              placeholder="aarav@example.in"
              aria-invalid={Boolean(errors.email) || undefined}
              aria-describedby={errors.email ? "email-error" : undefined}
              className={accountInputClass}
            />
            {errors.email && (
              <p id="email-error" className="mt-1 text-sm text-destructive">
                {errors.email}
              </p>
            )}
          </div>
          <div>
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
              <label htmlFor="password" className="text-sm font-medium">
                Password
              </label>
              {!isSignup && (
                <Link href="/forgot-password" className={recoveryLinkClass}>
                  Forgot password?
                </Link>
              )}
            </div>
            <PasswordInput
              id="password"
              name="password"
              autoComplete={isSignup ? "new-password" : "current-password"}
              required
              minLength={isSignup ? minimumPasswordLength : undefined}
              maxLength={maximumPasswordLength * 2}
              placeholder={
                isSignup ? "Create a password" : "Enter your password"
              }
              aria-invalid={Boolean(errors.password) || undefined}
              aria-describedby={
                errors.password
                  ? "password-error"
                  : isSignup
                    ? "password-hint"
                    : undefined
              }
            />
            {errors.password && (
              <p id="password-error" className="mt-1 text-sm text-destructive">
                {errors.password}
              </p>
            )}
            {isSignup && !errors.password && (
              <span
                id="password-hint"
                className="mt-2 block text-sm text-muted-foreground"
              >
                {passwordLengthHint} Spaces are welcome.
              </span>
            )}
          </div>
          <button
            type="submit"
            className="inline-flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary-hover disabled:cursor-wait disabled:opacity-60 lg:min-h-11"
          >
            {pending && (
              <span
                aria-hidden="true"
                className="size-4 rounded-full border-2 border-current border-r-transparent motion-safe:animate-spin"
              />
            )}
            {pending
              ? isSignup
                ? "Creating account…"
                : "Signing in…"
              : networkFailure
                ? "Try again"
                : isSignup
                  ? "Create account"
                  : "Log in"}
          </button>
        </fieldset>
      </form>
      {(!isSignup || !conflict) && (
        <div className="space-y-2 text-center text-sm text-muted-foreground">
          <p>
            {isSignup
              ? "Already have an account? "
              : "New to Make My Marriage? "}
            <Link
              href={isSignup ? "/login" : "/signup"}
              className="rounded font-semibold text-primary underline"
            >
              {isSignup ? "Sign in" : "Create an account"}
            </Link>
          </p>
          {isSignup && (
            <Link href="/forgot-password" className={recoveryLinkClass}>
              Forgot password?
            </Link>
          )}
        </div>
      )}
    </>
  );
}
