import Link from "next/link";
import { SkipLink } from "@/components/skip-link";
import {
  publicMetadata,
  siteDescription,
  siteName,
  siteOrigin,
} from "@/lib/site-metadata";
import { SampleWorkspace } from "./sample-workspace";
import { HomeBrand } from "./home-brand";
import { HomeHeader } from "./home-header";
import { HomeNavigation } from "./home-navigation";
import { HomeGuestOnly, HomePlanningLink, HomeSession } from "./home-session";
import { HomeFooter, HomepageSections } from "./homepage-sections";

export const metadata = publicMetadata({ path: "/" });

export default function HomePage() {
  const website = {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: siteName,
    url: siteOrigin + "/",
    description: siteDescription,
  };
  return (
    <HomeSession>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(website).replaceAll("<", "\\u003c"),
        }}
      />
      <SkipLink target="top" />
      <HomeHeader>
        <div className="public-container flex min-h-16 flex-wrap items-center justify-between gap-x-2 md:min-h-18 md:gap-x-3">
          <HomeBrand />
          <HomeNavigation />
        </div>
      </HomeHeader>

      <main id="top" tabIndex={-1} className="wrap-anywhere">
        <section
          aria-labelledby="home-heading"
          className="public-container flex flex-col items-center gap-4 px-4 pt-9 pb-8 text-center sm:px-8 md:gap-5 md:pt-14 md:pb-10 lg:pt-22 lg:pb-16"
        >
          <p className="inline-flex items-center gap-3 text-sm font-semibold text-primary before:h-px before:w-5 before:bg-accent after:h-px after:w-5 after:bg-accent">
            Plan together. Celebrate together.
          </p>
          <h1 id="home-heading" className="hero-title font-medium text-balance">
            Your wedding.{" "}
            <em className="block text-primary">Everything in place.</em>
          </h1>
          <p className="public-lead text-pretty text-muted-foreground">
            From the first checklist to the final memory, bring your wedding
            plans, your people and every little detail together in one
            workspace.
          </p>
          <div className="flex w-full flex-col gap-2 pt-1 sm:w-auto sm:flex-row sm:gap-4">
            <HomePlanningLink className="inline-flex min-h-12 items-center justify-center rounded-md bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-hover" />
            <a
              href="#sample-wedding"
              className="inline-flex min-h-12 items-center justify-center rounded-md border bg-card px-6 py-3 text-sm font-semibold text-foreground transition-colors hover:bg-secondary"
            >
              See a sample wedding
            </a>
          </div>
          <HomeGuestOnly>
            <p className="text-sm text-muted-foreground">
              Already have an account?{" "}
              <Link
                href="/login"
                className="rounded font-semibold text-primary underline"
              >
                Sign in
              </Link>
            </p>
          </HomeGuestOnly>
        </section>

        <SampleWorkspace />
        <HomepageSections />
      </main>
      <HomeFooter />
    </HomeSession>
  );
}
