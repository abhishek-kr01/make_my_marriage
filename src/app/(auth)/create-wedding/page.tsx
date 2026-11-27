import Link from "next/link";
import { pageAccount } from "@/server/auth/page-account";
import { weddingAccess } from "@/server/modules/weddings/wedding-access";
import { RestoreSession } from "@/features/auth/session-controls";
import { CreateWeddingForm } from "@/features/weddings/create-wedding-form";
import {
  OnboardingFrame,
  primaryAction,
  WorkspaceUnavailable,
} from "@/features/weddings/onboarding-frame";

export const metadata = {
  title: "Create a wedding | Make My Marriage",
  robots: { index: false },
};

export default async function CreateWeddingPage() {
  const account = await pageAccount();
  if (!account)
    return (
      <OnboardingFrame signedIn={false}>
        <RestoreSession destination="/create-wedding" />
      </OnboardingFrame>
    );
  const access = await weddingAccess(account.user.id);
  return (
    <OnboardingFrame>
      {access.kind === "unavailable" ? (
        <WorkspaceUnavailable />
      ) : access.kind === "ready" ? (
        <section className="mx-auto max-w-lg space-y-4 rounded-xl border bg-card p-6 sm:p-8">
          <h1 className="font-editorial text-3xl">
            You already belong to a wedding
          </h1>
          <p className="text-muted-foreground">
            Each organizer can belong to one active wedding at a time.
          </p>
          <div className="rounded-lg border bg-background p-4">
            <p className="break-words font-semibold">{access.wedding.title}</p>
            <p className="text-sm text-muted-foreground">
              {access.membership.role === "ADMIN" ? "Admin" : "Manager"}
            </p>
          </div>
          <Link className={primaryAction} href="/dashboard">
            Go to your existing workspace
          </Link>
        </section>
      ) : (
        <CreateWeddingForm />
      )}
    </OnboardingFrame>
  );
}
