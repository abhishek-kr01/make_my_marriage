import { publicMetadata } from "@/lib/site-metadata";
import Link from "next/link";
import { PublicInfo } from "@/features/support/public-info";
import { ReportForm } from "@/features/support/report-form";
import { InstallApp } from "@/features/support/install-app";
import { pageAccount } from "@/server/auth/page-account";

export const metadata = publicMetadata({
  path: "/support",
  title: "Help & Support | Make My Marriage",
  description:
    "Get help with wedding planning, accounts and guest access. Find answers to common questions, learn how to install the app or report a concern.",
});
export default async function SupportPage() {
  const account = await pageAccount();
  const email = process.env.SUPPORT_EMAIL;
  return (
    <PublicInfo title="Help & Support">
      <p>
        For help with planning, accounts, or guest access, start with the{" "}
        <Link className="text-primary underline" href="/#faqs">
          frequently asked questions
        </Link>
        .
      </p>
      {email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && (
        <p>
          <a className="text-primary underline" href={`mailto:${email}`}>
            Email support
          </a>{" "}
          for account access or privacy requests. Include the email address you
          use with the app and a short description. Keep passwords, verification
          codes and private links out of your message.
        </p>
      )}
      <ReportForm organizer={Boolean(account?.membership)} />
      <section className="workspace-card space-y-2">
        <h2 className="card-title">Install the app</h2>
        <InstallApp />
      </section>
    </PublicInfo>
  );
}
