import Link from "next/link";
import { HomeBrand } from "../home-brand";
import { SampleWorkspace } from "../sample-workspace";
import { publicMetadata } from "@/lib/site-metadata";
import { SkipLink } from "@/components/skip-link";

export const metadata = publicMetadata({
  path: "/sample-wedding",
  title: "Wedding Planning Dashboard Demo | Make My Marriage",
  description:
    "Explore a sample wedding dashboard with upcoming ceremonies, a shared checklist, expense totals and RSVP counts. This public example uses fictional data.",
});

export default function SampleWeddingPage() {
  return (
    <>
      <SkipLink />
      <header className="border-b bg-card">
        <div className="public-container flex min-h-16 flex-wrap items-center justify-between gap-x-4">
          <HomeBrand href="/" />
          <Link
            href="/#templates"
            className="inline-flex min-h-11 items-center text-sm font-semibold text-primary underline-offset-4 hover:underline"
          >
            Wedding website themes
          </Link>
        </div>
      </header>
      <main id="main-content" tabIndex={-1}>
        <div className="public-container space-y-3 py-8 sm:py-12">
          <h1 className="public-title">Wedding planning dashboard demo</h1>
          <p className="public-lead text-muted-foreground">
            Explore how a couple and their organizers can coordinate ceremonies,
            track expenses, check off tasks and see who is coming. All names and
            figures below are fictional.
          </p>
        </div>
        <SampleWorkspace standalone />
      </main>
    </>
  );
}
