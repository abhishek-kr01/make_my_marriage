import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { accessCookie } from "@/config/auth-config";
import { RestoreSession } from "@/features/auth/session-controls";
import {
  OperatorUnlock,
  PlatformConsole,
} from "@/features/settings/platform-console";
import { OnboardingFrame } from "@/features/weddings/onboarding-frame";
import { AuthError } from "@/server/auth/auth-errors";
import { pageAccount } from "@/server/auth/page-account";
import {
  platformCookie,
  platformSession,
} from "@/server/auth/platform-session";
import { platformUsage } from "@/server/modules/platform/platform-operations";

export const metadata = {
  title: "Platform operations | Make My Marriage",
  robots: { index: false },
};

export default async function PlatformPage() {
  const account = await pageAccount();
  if (!account)
    return (
      <OnboardingFrame signedIn={false}>
        <RestoreSession destination="/platform" />
      </OnboardingFrame>
    );
  if (!account.platformOperator) notFound();
  const jar = await cookies();
  const operator = await platformSession(
    jar.get(accessCookie)?.value,
    jar.get(platformCookie)?.value,
  ).catch((error: unknown) => {
    if (error instanceof AuthError && [401, 403].includes(error.status))
      return null;
    throw error;
  });
  return (
    <OnboardingFrame accountId={account.user.id}>
      {operator ? (
        <PlatformConsole initialUsage={await platformUsage()} />
      ) : (
        <OperatorUnlock />
      )}
    </OnboardingFrame>
  );
}
