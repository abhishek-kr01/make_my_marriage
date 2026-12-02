import { publicMetadata } from "@/lib/site-metadata";
import Link from "next/link";
import { PublicInfo } from "@/features/support/public-info";

export const metadata = publicMetadata({
  path: "/privacy",
  title: "Privacy Notice | Make My Marriage",
  description:
    "Learn how Make My Marriage handles wedding, organizer and guest information, including shared links, service providers, exports and deletion requests.",
});
export default function PrivacyPage() {
  return (
    <PublicInfo title="Privacy notice">
      <p>
        Pre-release notice. Final retention periods and contact details are
        subject to approval before public launch.
      </p>
      <h2 className="section-title">Information and sharing</h2>
      <p>
        Accounts and wedding workspaces hold information that organizers
        provide. Guest details, replies, receipt images, and workspace records
        are available only to authorized users. Organizers decide which wedding
        details or photos to share publicly or by invitation.
      </p>
      <p>
        We use service providers for hosting, private storage, and email
        delivery. Optional venue discovery sends the search terms and location
        to Google Maps. A published YouTube stream loads from YouTube when a
        visitor opens it.
      </p>
      <h2 className="section-title">Access and deletion</h2>
      <p>
        Organizers can export approved reports and request wedding deletion.
        Account holders can request account deletion. Deleted records may remain
        in restricted backups until those backups expire.
      </p>
      <p>
        Use{" "}
        <Link className="text-primary underline" href="/support">
          Help &amp; Support
        </Link>{" "}
        to raise a privacy concern.
      </p>
    </PublicInfo>
  );
}
