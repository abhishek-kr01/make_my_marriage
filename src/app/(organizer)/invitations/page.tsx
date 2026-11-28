import { GuestsPage } from "@/features/guests/guests-page";
export const metadata = {
  title: "Invitations & RSVP | Make My Marriage",
  robots: { index: false },
};
export default function Page() {
  return <GuestsPage invitations />;
}
