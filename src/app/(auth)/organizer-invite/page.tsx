import { AuthEntry } from "@/features/auth/auth-entry";
import { InvitationEntry } from "@/features/organizers/invitation-entry";

export const metadata = {
  title: "Organizer invitation | Make My Marriage",
  robots: { index: false },
  referrer: "no-referrer",
};

export default function OrganizerInvitePage() {
  return (
    <AuthEntry showSample={false}>
      <InvitationEntry />
    </AuthEntry>
  );
}
