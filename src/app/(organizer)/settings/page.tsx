import { redirect } from "next/navigation";
import { RestoreSession } from "@/features/auth/session-controls";
import { WeddingSettings } from "@/features/settings/wedding-settings";
import {
  OnboardingFrame,
  WorkspaceUnavailable,
} from "@/features/weddings/onboarding-frame";
import { WorkspaceShell } from "@/features/weddings/workspace-shell";
import { pageAccount } from "@/server/auth/page-account";
import { privateStorageAvailable } from "@/server/integrations/r2/private-storage";
import { weddingAccess } from "@/server/modules/weddings/wedding-access";
import { weddingDto } from "@/server/modules/weddings/wedding-service";

export const metadata = {
  title: "Wedding settings | Make My Marriage",
  robots: { index: false },
};

export default async function SettingsPage() {
  const account = await pageAccount();
  if (!account)
    return (
      <OnboardingFrame signedIn={false}>
        <RestoreSession destination="/settings" />
      </OnboardingFrame>
    );
  const access = await weddingAccess(account.user.id);
  if (access.kind === "unavailable")
    return (
      <OnboardingFrame>
        <WorkspaceUnavailable />
      </OnboardingFrame>
    );
  if (access.kind !== "ready") redirect("/welcome");
  const wedding = weddingDto(access.wedding);
  return (
    <WorkspaceShell
      account={{ ...account, membership: access.membership }}
      wedding={wedding}
    >
      <WeddingSettings
        wedding={wedding}
        admin={access.membership.role === "ADMIN"}
        storageEnabled={privateStorageAvailable()}
      />
    </WorkspaceShell>
  );
}
