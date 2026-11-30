import Link from "next/link";
import type { ReactNode } from "react";
import { BrandMark } from "@/components/brand-mark";
import {
  ProtectedSession,
  SignOutButton,
} from "@/features/auth/session-controls";

export const primaryAction =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-60";
export const secondaryAction =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-md border bg-card px-4 text-sm font-semibold text-primary hover:bg-primary-tint";

export function OnboardingFrame({
  children,
  signedIn = true,
  accountId,
}: {
  children: ReactNode;
  signedIn?: boolean;
  accountId?: string;
}) {
  const frame = (
    <div className="min-h-dvh">
      <header className="border-b bg-card">
        <div className="onboarding-container flex min-h-17 flex-wrap items-center justify-between gap-3 py-2">
          <Link
            href="/"
            className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold sm:text-base"
          >
            <BrandMark className="size-8 shrink-0 text-primary" />
            Make My Marriage
          </Link>
          {signedIn && <SignOutButton compact />}
        </div>
      </header>
      <main className="onboarding-container py-8 sm:py-12">{children}</main>
    </div>
  );
  return signedIn ? (
    <ProtectedSession userId={accountId}>{frame}</ProtectedSession>
  ) : (
    frame
  );
}

export function WorkspaceUnavailable() {
  return (
    <section className="mx-auto max-w-lg space-y-4 rounded-xl border bg-card p-6 sm:p-8">
      <h1 className="page-title">Workspace access unavailable</h1>
      <p className="text-muted-foreground">
        Contact support to review your account’s workspace access. Share the
        email you use to sign in.
      </p>
      <Link href="/support" className={secondaryAction}>
        Contact support
      </Link>
    </section>
  );
}
