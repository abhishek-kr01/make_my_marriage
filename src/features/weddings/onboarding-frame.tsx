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
}: {
  children: ReactNode;
  signedIn?: boolean;
}) {
  const frame = (
    <div className="min-h-dvh">
      <header className="border-b bg-card">
        <div className="mx-auto flex min-h-17 max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-2 sm:px-8">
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
      <main className="mx-auto max-w-4xl px-4 py-10 sm:px-8 sm:py-16">
        {children}
      </main>
    </div>
  );
  return signedIn ? <ProtectedSession>{frame}</ProtectedSession> : frame;
}

export function WorkspaceUnavailable() {
  return (
    <section className="mx-auto max-w-lg space-y-4 rounded-xl border bg-card p-6 sm:p-8">
      <h1 className="font-editorial text-3xl">Workspace access unavailable</h1>
      <p className="text-muted-foreground">
        This account can’t open its workspace right now. If you need help, visit
        Help &amp; Support.
      </p>
      <Link href="/#faqs" className={secondaryAction}>
        Help &amp; Support
      </Link>
    </section>
  );
}
