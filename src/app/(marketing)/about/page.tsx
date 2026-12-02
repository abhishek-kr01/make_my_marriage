import { publicMetadata } from "@/lib/site-metadata";
import Link from "next/link";
import { PublicInfo } from "@/features/support/public-info";

export const metadata = publicMetadata({
  path: "/about",
  title: "About Make My Marriage",
  description:
    "Meet Make My Marriage, a shared wedding planning workspace for organizing events, checklists, vendors, expenses, guest invitations and RSVPs.",
});
export default function AboutPage() {
  return (
    <PublicInfo title="About Make My Marriage">
      <p>Plan together. Celebrate together.</p>
      <p>
        Make My Marriage brings wedding schedules, checklists, guest lists,
        expenses, and shared memories into a workspace for couples and their
        organizers.
      </p>
      <p>
        <Link className="text-primary underline" href="/support">
          Get in touch
        </Link>
      </p>
    </PublicInfo>
  );
}
