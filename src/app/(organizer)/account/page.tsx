import { cookies } from "next/headers";
import { accessCookie } from "@/config/auth-config";
import { RestoreSession } from "@/features/auth/session-controls";
import { AccountSettings } from "@/features/settings/account-settings";
import { OnboardingFrame } from "@/features/weddings/onboarding-frame";
import { WorkspaceShell } from "@/features/weddings/workspace-shell";
import { AuthError } from "@/server/auth/auth-errors";
import { privateStorageAvailable } from "@/server/integrations/r2/private-storage";
import { profileDto } from "@/server/modules/auth/account-settings";
import {
  authenticatedAccount,
  meDto,
} from "@/server/modules/auth/auth-service";
import { weddingAccess } from "@/server/modules/weddings/wedding-access";
import { weddingDto } from "@/server/modules/weddings/wedding-service";

export const metadata = {
  title: "My profile | Make My Marriage",
  robots: { index: false },
};

export default async function AccountPage() {
  const { user } = await authenticatedAccount(
    (await cookies()).get(accessCookie)?.value,
  ).catch((error: unknown) => {
    if (error instanceof AuthError && error.status === 401)
      return { user: null };
    throw error;
  });
  if (!user)
    return (
      <OnboardingFrame signedIn={false}>
        <RestoreSession destination="/account" />
      </OnboardingFrame>
    );
  const [profile, workspace] = await Promise.all([
    profileDto(user),
    weddingAccess(user._id),
  ]);
  const settings = (
    <AccountSettings
      profile={profile}
      storageEnabled={privateStorageAvailable()}
    />
  );
  return workspace.kind === "ready" ? (
    <WorkspaceShell
      account={meDto(user, workspace.membership)}
      wedding={weddingDto(workspace.wedding)}
    >
      {settings}
    </WorkspaceShell>
  ) : (
    <OnboardingFrame accountId={String(user._id)}>{settings}</OnboardingFrame>
  );
}
