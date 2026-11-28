import { redirect } from "next/navigation";
import { RestoreSession } from "@/features/auth/session-controls";
import { OrganizerRoster } from "@/features/organizers/organizer-roster";
import {
  OnboardingFrame,
  WorkspaceUnavailable,
} from "@/features/weddings/onboarding-frame";
import { WorkspaceShell } from "@/features/weddings/workspace-shell";
import { pageAccount } from "@/server/auth/page-account";
import {
  hasAnotherAdmin,
  listOrganizers,
  organizerId,
} from "@/server/modules/organizers/organizer-members";
import { weddingAccess } from "@/server/modules/weddings/wedding-access";
import { weddingDto } from "@/server/modules/weddings/wedding-service";

export const metadata = {
  title: "Organizers | Make My Marriage",
  robots: { index: false },
};

export default async function OrganizersPage() {
  const account = await pageAccount();
  if (!account)
    return (
      <OnboardingFrame signedIn={false}>
        <RestoreSession destination="/organizers" />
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
  const members = await listOrganizers(account.user.id, {
    status: "ACTIVE",
    page: 1,
    limit: 100,
  });
  const lastAdmin =
    access.membership.role === "ADMIN" &&
    !(await hasAnotherAdmin(
      access.wedding._id,
      organizerId(access.membership.id),
    ));
  return (
    <WorkspaceShell
      account={{ ...account, membership: access.membership }}
      wedding={weddingDto(access.wedding)}
    >
      <OrganizerRoster
        initial={members.data}
        membership={access.membership}
        lastAdmin={lastAdmin}
      />
    </WorkspaceShell>
  );
}
