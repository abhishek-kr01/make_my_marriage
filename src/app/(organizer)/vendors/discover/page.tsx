import { redirect } from "next/navigation";
import { RestoreSession } from "@/features/auth/session-controls";
import { VendorDiscovery } from "@/features/planning/vendor-discovery";
import {
  OnboardingFrame,
  WorkspaceUnavailable,
} from "@/features/weddings/onboarding-frame";
import { WorkspaceShell } from "@/features/weddings/workspace-shell";
import { pageAccount } from "@/server/auth/page-account";
import { placesAvailable } from "@/server/integrations/google-places/search-places";
import { listPlanning } from "@/server/modules/planning/planning-read";
import { weddingAccess } from "@/server/modules/weddings/wedding-access";
import { weddingDto } from "@/server/modules/weddings/wedding-service";
import { vendorCategories } from "@/shared/contracts/planning";

export const metadata = {
  title: "Discover vendors | Make My Marriage",
  robots: { index: false },
};

export default async function DiscoverVendorsPage() {
  const account = await pageAccount();
  if (!account)
    return (
      <OnboardingFrame signedIn={false}>
        <RestoreSession destination="/vendors/discover" />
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
  const events = await listPlanning("events", account.user.id, { limit: 100 });
  return (
    <WorkspaceShell
      account={{ ...account, membership: access.membership }}
      wedding={weddingDto(access.wedding)}
    >
      <VendorDiscovery
        configured={placesAvailable()}
        city={access.wedding.location?.city ?? undefined}
        categories={[
          ...new Set([
            ...vendorCategories,
            ...(access.wedding.settings?.customVendorCategories ?? []),
          ]),
        ]}
        events={events.data.map(({ id, name }) => ({ id, name }))}
      />
    </WorkspaceShell>
  );
}
