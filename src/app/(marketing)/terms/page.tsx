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
      <p>
        Pre-release terms for the review environment. Final terms require
        approval before public launch.
      </p>
      <h2 className="section-title">Use of this service</h2>
      <p>
        Use invitation links and gallery sharing only with the intended
        recipients. Upload and share photographs or other material that you have
        permission to use. Do not use the service to send spam or interfere with
        another wedding workspace.
      </p>
      <p>
        Organizers manage access to their workspace and choose what guests can
        see. Third-party websites, vendors and livestreams have their own terms.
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
