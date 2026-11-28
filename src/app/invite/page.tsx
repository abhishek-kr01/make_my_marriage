import { GuestInvitation } from "@/features/guests/guest-invitation";
export const metadata = {
  title: "Private wedding invitation | Make My Marriage",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};
export default function InvitationPage() {
  return <GuestInvitation />;
}
