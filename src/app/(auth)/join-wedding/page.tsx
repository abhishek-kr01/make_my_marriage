import Link from "next/link";
import { ArrowLeft, Mail } from "lucide-react";
import { pageAccount } from "@/server/auth/page-account";
import { weddingAccess } from "@/server/modules/weddings/wedding-access";
import { RestoreSession } from "@/features/auth/session-controls";
import {
  OnboardingFrame,
  primaryAction,
  WorkspaceUnavailable,
} from "@/features/weddings/onboarding-frame";

export const metadata = {
  title: "Join a wedding | Make My Marriage",
  robots: { index: false },
};

export default async function JoinWeddingPage() {
  const account = await pageAccount();
  if (!account)
    return (
      <OnboardingFrame signedIn={false}>
        <RestoreSession destination="/join-wedding" />
      </OnboardingFrame>
    );
  const access = await weddingAccess(account.user.id);
  if (access.kind === "unavailable")
    return (
      <OnboardingFrame>
        <WorkspaceUnavailable />
      </OnboardingFrame>
    );
  return (
    <OnboardingFrame>
      <div className="mx-auto max-w-lg space-y-5">
        <Link
          href={access.kind === "ready" ? "/dashboard" : "/welcome"}
          className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-primary"
        >
          <ArrowLeft size={16} aria-hidden="true" />
          {access.kind === "ready" ? "Back to overview" : "Back to onboarding"}
        </Link>
        <section className="space-y-4 rounded-xl border bg-card p-6 sm:p-8">
          <span className="inline-flex rounded-lg bg-primary-tint p-3 text-primary">
            <Mail size={22} aria-hidden="true" />
          </span>
          <h1 className="font-editorial text-3xl">Join an existing wedding</h1>
          <p className="text-muted-foreground">
            To protect wedding privacy, joining requires a secure invitation
            from a wedding Admin.
          </p>
          {access.kind === "ready" ? (
            <>
              <p>Your account already belongs to an active wedding.</p>
              <Link href="/dashboard" className={primaryAction}>
                Go to your existing workspace
              </Link>
            </>
          ) : (
            <>
              <ol className="list-decimal space-y-3 pl-5">
                <li>Ask the wedding Admin to invite your email address.</li>
                <li>Open the secure invitation from your inbox.</li>
                <li>Confirm your role and accept the invitation.</li>
              </ol>
              <p className="rounded-lg bg-primary-tint p-3 text-sm text-primary">
                Organizer invitations will become available in a later release.
              </p>
            </>
          )}
          <p className="text-sm text-muted-foreground">
            Each account can belong to one active wedding at a time.
          </p>
        </section>
        <Link
          href="/#faqs"
          className="inline-flex min-h-11 items-center text-sm font-semibold text-primary underline"
        >
          Need help?
        </Link>
      </div>
    </OnboardingFrame>
  );
}
