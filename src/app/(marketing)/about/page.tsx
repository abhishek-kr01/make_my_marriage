import Link from "next/link";
import { PublicInfo } from "@/features/support/public-info";

export const metadata = { title: "About | Make My Marriage" };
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
