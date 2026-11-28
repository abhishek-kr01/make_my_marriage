import { redirect } from "next/navigation";
import { RestoreSession } from "@/features/auth/session-controls";
import {
  OnboardingFrame,
  WorkspaceUnavailable,
} from "@/features/weddings/onboarding-frame";
import { WorkspaceShell } from "@/features/weddings/workspace-shell";
import { pageAccount } from "@/server/auth/page-account";
import { listPlanning } from "@/server/modules/planning/planning-read";
import { listStreams } from "@/server/modules/websites/livestream-service";
import { coverUploadAvailable } from "@/server/modules/websites/website-cover";
import {
  currentWebsite,
  previewWebsite,
} from "@/server/modules/websites/website-service";
import { weddingAccess } from "@/server/modules/weddings/wedding-access";
import { weddingDto } from "@/server/modules/weddings/wedding-service";
import { LivestreamEditor } from "./livestream-editor";
import { WebsiteEditor } from "./website-editor";

export async function WebsiteWorkspace({
  livestream = false,
}: {
  livestream?: boolean;
}) {
  const account = await pageAccount();
  if (!account)
    return (
      <OnboardingFrame signedIn={false}>
        <RestoreSession destination={livestream ? "/livestream" : "/website"} />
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
  const userId = account.user.id;
  const wedding = weddingDto(access.wedding);
  let content;
  if (livestream) {
    const [events, streams] = await Promise.all([
      listPlanning("events", userId, { limit: 100 }),
      listStreams(userId, { page: 1, limit: 100 }),
    ]);
    content = (
      <LivestreamEditor
        initial={streams.data}
        events={events.data}
        timezone={access.wedding.timezone}
      />
    );
  } else {
    const initial = await currentWebsite(userId);
    content = (
      <WebsiteEditor
        initial={initial}
        preview={initial ? await previewWebsite(userId) : null}
        wedding={wedding}
        coverEnabled={coverUploadAvailable()}
      />
    );
  }
  return (
    <WorkspaceShell
      account={{ ...account, membership: access.membership }}
      wedding={wedding}
    >
      {content}
    </WorkspaceShell>
  );
}
