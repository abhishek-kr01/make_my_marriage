import { redirect } from "next/navigation";
import { RestoreSession } from "@/features/auth/session-controls";
import {
  OnboardingFrame,
  WorkspaceUnavailable,
} from "@/features/weddings/onboarding-frame";
import { WorkspaceShell } from "@/features/weddings/workspace-shell";
import { pageAccount } from "@/server/auth/page-account";
import { weddingAccess } from "@/server/modules/weddings/wedding-access";
import { weddingDto } from "@/server/modules/weddings/wedding-service";
import { guestStats, listGuests } from "@/server/modules/guests/guest-service";
import { listPlanning } from "@/server/modules/planning/planning-read";
import { GuestWorkspace } from "./guest-workspace";
export async function GuestsPage({
  invitations = false,
}: {
  invitations?: boolean;
}) {
  const destination = invitations ? "/invitations" : "/guests";
  const account = await pageAccount();
  if (!account)
    return (
      <OnboardingFrame signedIn={false}>
        <RestoreSession destination={destination} />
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
  const [initial, stats, events] = await Promise.all([
    listGuests(account.user.id, { page: 1, limit: 20 }),
    guestStats(account.user.id),
    listPlanning("events", account.user.id, { limit: 100 }),
  ]);
  return (
    <WorkspaceShell
      account={{ ...account, membership: access.membership }}
      wedding={weddingDto(access.wedding)}
    >
      <GuestWorkspace
        initial={initial}
        initialStats={stats}
        events={events.data}
        invitations={invitations}
        bulkEmailAllowed={Boolean(access.wedding.settings?.bulkEmailEnabled)}
        defaultAllowance={access.wedding.settings?.defaultAdditionalGuests ?? 5}
      />
    </WorkspaceShell>
  );
}
