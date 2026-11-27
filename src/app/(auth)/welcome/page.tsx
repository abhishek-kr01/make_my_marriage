import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, Mail, Plus } from "lucide-react";
import { pageAccount } from "@/server/auth/page-account";
import { weddingAccess } from "@/server/modules/weddings/wedding-access";
import { RestoreSession } from "@/features/auth/session-controls";
import {
  OnboardingFrame,
  primaryAction,
  secondaryAction,
  WorkspaceUnavailable,
} from "@/features/weddings/onboarding-frame";

export const metadata = {
  title: "Welcome | Make My Marriage",
  robots: { index: false },
};

export default async function WelcomePage() {
  const account = await pageAccount();
  if (!account)
    return (
      <OnboardingFrame signedIn={false}>
        <RestoreSession destination="/welcome" />
      </OnboardingFrame>
    );
  const access = await weddingAccess(account.user.id);
  if (access.kind === "ready") redirect("/dashboard");
  if (access.kind === "unavailable")
    return (
      <OnboardingFrame>
        <WorkspaceUnavailable />
      </OnboardingFrame>
    );

  return (
    <OnboardingFrame>
      <div className="mx-auto mb-8 max-w-2xl space-y-3 text-center sm:mb-10">
        <h1 className="font-editorial text-4xl leading-tight sm:text-5xl">
          Something beautiful is about to begin.
        </h1>
        <p className="text-pretty text-muted-foreground">
          Start a new wedding workspace or join an existing one with an
          organizer invitation.
        </p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <section className="flex flex-col items-start gap-4 rounded-xl border bg-card p-5 sm:p-7">
          <span className="rounded-lg bg-primary-tint p-3 text-primary">
            <Plus aria-hidden="true" size={22} />
          </span>
          <h2 className="font-editorial text-2xl">Create a wedding</h2>
          <p className="grow text-muted-foreground">
            Set up a shared workspace for your ceremonies, guests, and expenses.
            You’ll be its first Admin.
          </p>
          <Link href="/create-wedding" className={primaryAction}>
            Create a wedding <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </section>
        <section className="flex flex-col items-start gap-4 rounded-xl border bg-card p-5 sm:p-7">
          <span className="rounded-lg bg-secondary p-3 text-primary">
            <Mail aria-hidden="true" size={22} />
          </span>
          <h2 className="font-editorial text-2xl">Join a wedding</h2>
          <p className="grow text-muted-foreground">
            Joining a partner or family member? Use the secure organizer
            invitation sent to your email.
          </p>
          <Link href="/join-wedding" className={secondaryAction}>
            How to join <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </section>
      </div>
      <p className="mt-6 text-center text-sm text-muted-foreground">
        Each account can belong to one active wedding at a time.
      </p>
    </OnboardingFrame>
  );
}
