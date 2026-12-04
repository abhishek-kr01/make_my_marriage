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
        Make My Marriage uses account and wedding information to provide
        planning, invitations, RSVPs and sharing.
      </p>
      <h2 className="section-title">Information and sharing</h2>
      <p>
        Workspaces can contain plans, guest contact details, RSVP responses,
        receipts and photos. Workspace access is restricted to authorized
        organizers. Organizers choose which wedding details and photos to share.
        Anyone with a valid guest link may be able to view shared content or
        respond within that link’s permissions.
      </p>
      <p>
        Vercel hosts the app, MongoDB Atlas stores application records,
        Cloudflare R2 stores media, and Resend delivers email. Opening a wedding
        livestream can load content from YouTube.
      </p>
      <p>
        When you search for vendors, we send your search and selected location
        to Google Maps. If you choose to use your current location, the search
        uses approximate coordinates. See the{" "}
        <a
          className="text-primary underline"
          href="https://policies.google.com/privacy"
        >
          Google Privacy Policy
        </a>
        .
      </p>
      <h2 className="section-title">Access, retention and deletion</h2>
      <p>
        Authorized organizers can export the reports available to them. We keep
        completed wedding records and media until an authorized deletion. An
        access cutoff can end access while the data stays in place.
      </p>
      <p>
        A wedding Admin can request wedding deletion, and account holders can
        request deletion of their own account. Once a deletion request is
        accepted, access to the affected account or wedding ends and background
        cleanup removes its associated records and stored files.
      </p>
      <p>
        Use{" "}
        <Link className="text-primary underline" href="/support">
          Help &amp; Support
        </Link>{" "}
        for a privacy request or concern.
      </p>
    </PublicInfo>
  );
}
