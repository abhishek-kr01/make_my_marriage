"use client";

import { useEffect, useState, type ReactNode } from "react";
import type { MeDTO } from "@/shared/contracts/account-dto";
import {
  clearRefreshAttempt,
  deferRefreshAttempt,
  rememberRefreshAttempt,
  withSessionRefreshLock,
} from "./session-lock";

let restoring: Promise<MeDTO | null> | undefined;
const signOutEventKey = "mmm-sign-out";

class RefreshRateLimited extends Error {
  constructor() {
    super("Too many session checks. Please wait and try again.");
  }
}

async function readSession(): Promise<MeDTO | "expired" | null> {
  const me = await fetch("/api/v1/auth/me", {
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
  });
  if (me.ok) {
    const { data }: { data?: MeDTO } = await me.json();
    if (data?.user) return data;
  }
  if (me.status !== 401) throw new Error("Account access is unavailable.");
  const { error } = await me.json();
  return error?.code === "ACCESS_EXPIRED" ? "expired" : null;
}

async function refreshIfNeeded() {
  const status = await readSession();
  if (status !== "expired") return status;

  return withSessionRefreshLock(async () => {
    const current = await readSession();
    if (current !== "expired") return current;
    const attempt = rememberRefreshAttempt();
    if (attempt === "deferred") throw new RefreshRateLimited();
    if (attempt === "uncertain") return null;

    let response: Response;
    try {
      response = await fetch("/api/v1/auth/refresh", {
        method: "POST",
        signal: AbortSignal.timeout(20_000),
      });
    } catch {
      // Keep the marker so another tab won't replay a possibly consumed cookie.
      return null;
    }
    if (response.ok || response.status === 401) clearRefreshAttempt();
    if (response.status === 429) {
      const payload = await response.json().catch(() => null);
      if (payload?.error?.code === "RATE_LIMITED") {
        deferRefreshAttempt(response.headers.get("Retry-After"));
        throw new RefreshRateLimited();
      }
    }
    if (!response.ok) return null;
    const { data }: { data?: MeDTO } = await response.json();
    return data?.user ? data : null;
  });
}

export async function restoreSession(): Promise<MeDTO | null> {
  if (!restoring) {
    restoring = refreshIfNeeded().finally(() => {
      restoring = undefined;
    });
  }
  return restoring;
}

export function RestoreSession({
  guestForm,
  destination,
}: { guestForm?: ReactNode; destination?: string } = {}) {
  const [attempt, setAttempt] = useState(0);
  const [failure, setFailure] = useState("");
  const [signedOut, setSignedOut] = useState(false);
  const checkingGuest = guestForm != null;

  useEffect(() => {
    let active = true;
    function verify() {
      void restoreSession().then(
        (account) => {
          if (!active) return;
          if (account)
            window.location.replace(
              destination ?? (account.membership ? "/dashboard" : "/welcome"),
            );
          else if (checkingGuest) {
            setFailure("");
            setSignedOut(true);
          } else window.location.replace("/login");
        },
        (error: unknown) => {
          if (!active) return;
          setFailure(
            error instanceof RefreshRateLimited
              ? error.message
              : "We couldn’t check your session. Please try again.",
          );
        },
      );
    }
    function checkRestoredPage(event: PageTransitionEvent) {
      if (event.persisted) verify();
    }
    verify();
    if (checkingGuest) window.addEventListener("pageshow", checkRestoredPage);
    return () => {
      active = false;
      window.removeEventListener("pageshow", checkRestoredPage);
    };
  }, [attempt, checkingGuest, destination]);

  if (checkingGuest && signedOut) return guestForm;
  if (!failure) {
    return (
      <p role="status" className="mt-4 text-sm text-muted-foreground">
        Checking your session…
      </p>
    );
  }
  return (
    <div className="mt-4 space-y-3 text-sm">
      <p role="alert">{failure}</p>
      <button
        type="button"
        className="min-h-11 cursor-pointer rounded-md border px-4 font-semibold text-primary"
        onClick={() => {
          setFailure("");
          setAttempt(attempt + 1);
        }}
      >
        Try again
      </button>
    </div>
  );
}

export function ProtectedSession({
  children,
  userId,
  weddingId,
  weddingRole,
}: {
  children: ReactNode;
  userId?: string;
  weddingId?: string;
  weddingRole?: NonNullable<MeDTO["membership"]>["role"];
}) {
  const [signedOut, setSignedOut] = useState(false);

  useEffect(() => {
    let active = true;
    function leaveProtectedPage(destination = "/login") {
      if (!active) return;
      active = false;
      setSignedOut(true);
      window.location.replace(destination);
    }
    function checkStorage(event: StorageEvent) {
      if (event.key === signOutEventKey && event.newValue) leaveProtectedPage();
    }
    function verify() {
      void restoreSession()
        .then((account) => {
          if (!account) leaveProtectedPage();
          else if (userId && account.user.id !== userId)
            leaveProtectedPage("/welcome");
          else if (weddingId && account.membership?.weddingId !== weddingId)
            leaveProtectedPage("/welcome");
          else if (weddingRole && account.membership?.role !== weddingRole)
            leaveProtectedPage(window.location.pathname);
        })
        .catch(() => {
          // A temporary request failure does not mean the session was revoked.
        });
    }
    function checkVisibility() {
      if (document.visibilityState === "visible") verify();
    }
    function checkRestoredPage(event: PageTransitionEvent) {
      if (event.persisted) verify();
    }

    window.addEventListener("storage", checkStorage);
    window.addEventListener("pageshow", checkRestoredPage);
    window.addEventListener("focus", checkVisibility);
    document.addEventListener("visibilitychange", checkVisibility);
    const poll = weddingId
      ? window.setInterval(checkVisibility, 20_000)
      : undefined;
    verify();
    return () => {
      active = false;
      window.clearInterval(poll);
      window.removeEventListener("storage", checkStorage);
      window.removeEventListener("pageshow", checkRestoredPage);
      window.removeEventListener("focus", checkVisibility);
      document.removeEventListener("visibilitychange", checkVisibility);
    };
  }, [userId, weddingId, weddingRole]);

  return signedOut ? null : children;
}

export async function signOutSession() {
  const response = await fetch("/api/v1/auth/logout", {
    method: "POST",
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) throw new Error("Sign-out failed.");
  clearRefreshAttempt();
  try {
    // Signal other tabs without storing account data or credentials.
    window.localStorage.setItem(signOutEventKey, crypto.randomUUID());
  } catch {
    // Tabs still recheck their session when made visible.
  }
}

export function SignOutButton({ compact = false }: { compact?: boolean } = {}) {
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);

  async function signOut() {
    setPending(true);
    setFailed(false);
    try {
      await signOutSession();
      window.location.replace("/login");
      return;
    } catch {
      // The user can retry if the request did not reach the account service.
    }
    setFailed(true);
    setPending(false);
  }

  return (
    <div className={compact ? "space-y-1" : "mt-6 space-y-3"}>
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
