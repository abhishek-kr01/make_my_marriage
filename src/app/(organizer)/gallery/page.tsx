import { redirect } from "next/navigation";
import { RestoreSession } from "@/features/auth/session-controls";
import { GalleryWorkspace } from "@/features/media/gallery-workspace";
import {
  OnboardingFrame,
  WorkspaceUnavailable,
} from "@/features/weddings/onboarding-frame";
import { WorkspaceShell } from "@/features/weddings/workspace-shell";
import { pageAccount } from "@/server/auth/page-account";
import { privateStorageAvailable } from "@/server/integrations/r2/private-storage";
import { gallerySettings } from "@/server/modules/media/gallery-access";
import { listAlbums, mediaUsage } from "@/server/modules/media/gallery-service";
import { listPlanning } from "@/server/modules/planning/planning-read";
import { weddingAccess } from "@/server/modules/weddings/wedding-access";
import { weddingDto } from "@/server/modules/weddings/wedding-service";

export const metadata = {
  title: "Photo gallery | Make My Marriage",
  robots: { index: false },
};

export default async function GalleryPage() {
  const account = await pageAccount();
  if (!account)
    return (
      <OnboardingFrame signedIn={false}>
        <RestoreSession destination="/gallery" />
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
  const id = account.user.id;
  const [albums, settings, usage, events] = await Promise.all([
    listAlbums(id, { page: 1, limit: 50 }),
    gallerySettings(id),
    mediaUsage(id),
    listPlanning("events", id, { limit: 100 }),
  ]);
  return (
    <WorkspaceShell
      account={{ ...account, membership: access.membership }}
      wedding={weddingDto(access.wedding)}
    >
      <GalleryWorkspace
        initialAlbums={albums.data}
        initialSettings={settings}
        initialUsage={{ limits: usage.limits ?? {}, usage: usage.usage }}
        events={events.data.map((event) => ({
          id: event.id,
          name: event.name,
        }))}
        storageEnabled={privateStorageAvailable()}
      />
    </WorkspaceShell>
  );
}
