"use client";

import { useEffect, useState } from "react";

let restoring: Promise<boolean> | undefined;

async function restore(): Promise<boolean> {
  if (!restoring) {
    const perform = async () => {
      const me = await fetch("/api/v1/auth/me", { cache: "no-store" });
      if (me.ok) return true;
      if (me.status !== 401) throw new Error("Account access is unavailable.");
      const response = await fetch("/api/v1/auth/refresh", { method: "POST" });
      if (response.status === 401) return false;
      if (!response.ok) throw new Error("Session refresh failed.");
      return true;
    };
    const run = async () =>
      navigator.locks
        ? await navigator.locks.request("mmm-session-refresh", perform)
        : await perform();
    restoring = run().finally(() => {
      restoring = undefined;
    });
  }
  return restoring;
}

export function RestoreSession() {
  const [attempt, setAttempt] = useState(0);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    void restore().then(
      (signedIn) => {
        if (active) window.location.replace(signedIn ? "/welcome" : "/login");
      },
      () => {
        if (active) setFailed(true);
      },
    );
    return () => {
      active = false;
    };
  }, [attempt]);

  if (!failed) {
    return (
      <p role="status" className="mt-4 text-sm text-muted-foreground">
        Checking your session…
      </p>
    );
  }
  return (
    <div className="mt-4 space-y-3 text-sm">
      <p role="alert">We couldn’t check your session. Please try again.</p>
      <button
        type="button"
        className="min-h-11 cursor-pointer rounded-md border px-4 font-semibold text-primary"
        onClick={() => {
          setFailed(false);
          setAttempt(attempt + 1);
        }}
      >
        Try again
      </button>
    </div>
  );
}

export function SignOutButton() {
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);

  async function signOut() {
    setPending(true);
    setFailed(false);
    try {
      const response = await fetch("/api/v1/auth/logout", { method: "POST" });
      if (response.ok) {
        window.location.replace("/login");
        return;
      }
    } catch {
      // The user can retry if the request did not reach the account service.
    }
    setFailed(true);
    setPending(false);
  }

  return (
    <div className="mt-6 space-y-3">
      <button
        type="button"
        onClick={signOut}
        disabled={pending}
        className="min-h-11 cursor-pointer rounded-md border px-4 text-sm font-semibold text-primary hover:bg-secondary disabled:opacity-60"
      >
        {pending ? "Signing out…" : "Sign out"}
      </button>
      {failed && (
        <p role="alert" className="text-sm text-destructive">
          We couldn’t sign you out. Please try again.
        </p>
      )}
    </div>
  );
}
