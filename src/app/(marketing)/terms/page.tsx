import { publicMetadata } from "@/lib/site-metadata";
import Link from "next/link";
import { PublicInfo } from "@/features/support/public-info";

export const metadata = publicMetadata({
  path: "/terms",
  title: "Terms of Use | Make My Marriage",
  description:
    "Read the Make My Marriage terms for managing a wedding workspace, sharing invitations and photos, and using third-party wedding services.",
});
export default function TermsPage() {
  return (
    <PublicInfo title="Terms of use">
      <h2 className="section-title">Use of this service</h2>
      <p>
        Use Make My Marriage to plan and share wedding information with your
        organizers and guests. Share invitation and gallery links with their
        intended recipients. Upload guest information, photos or other material
        only when you have permission to use it.
      </p>
      <p>
        Organizers manage access to their workspace and choose what guests can
        see. Use invitations and reminders for the wedding they relate to. Do
        not send spam or attempt to access or interfere with another wedding’s
        workspace. Third-party websites, vendors and livestreams may have their
        own terms.
      </p>
      <p>
        Vendor discovery includes Google Maps features and content. Your use of
        those features and content is subject to the current{" "}
        <a
          className="text-primary underline"
          href="https://maps.google.com/help/terms_maps/"
        >
          Google Maps End User Additional Terms of Service
        </a>{" "}
        and the current{" "}
        <a
          className="text-primary underline"
          href="https://policies.google.com/privacy"
        >
          Google Privacy Policy
        </a>
        .
      </p>
      <p>
        See the{" "}
        <Link className="text-primary underline" href="/privacy">
          Privacy notice
        </Link>{" "}
        for information on access, retention and deletion.
      </p>
      <p>
        Use{" "}
        <Link className="text-primary underline" href="/support">
          Help &amp; Support
        </Link>{" "}
        to report unwanted content or ask a question.
      </p>
    </PublicInfo>
  );
}
