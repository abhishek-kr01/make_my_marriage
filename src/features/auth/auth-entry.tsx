import Link from "next/link";
import type { ReactNode } from "react";
import { BrandMark } from "@/components/brand-mark";

export function AuthHeading({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <div className="space-y-2">
      <h1 className="page-title auth-title font-medium">{title}</h1>
      <p className="text-pretty text-muted-foreground">{description}</p>
    </div>
  );
}

export function AuthEntry({
  children,
  showSample = true,
}: {
  children: ReactNode;
  showSample?: boolean;
}) {
  return (
    <div className={showSample ? "grid min-h-dvh lg:grid-cols-2" : "bg-card"}>
      <main
        className={`flex min-h-dvh min-w-0 flex-col justify-between px-5 py-6 sm:px-10 lg:bg-card lg:px-[var(--public-gutter)] lg:py-8 ${showSample ? "lg:border-r" : ""}`}
      >
        <Link
          href="/"
          className="inline-flex min-h-10 w-fit items-center gap-2 rounded text-sm font-medium text-muted-foreground hover:text-foreground"
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            className="size-4"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="m12 19-7-7 7-7M19 12H5" />
          </svg>
          Back to home
        </Link>

        <div className="auth-content space-y-6 py-8 lg:py-12">
          <p className="flex items-center gap-3 text-xl font-semibold tracking-tight">
            <BrandMark className="size-8 shrink-0 text-primary" />
            Make My Marriage
          </p>
          {children}
        </div>

        <footer className="border-t pt-4 text-center text-sm text-muted-foreground lg:flex lg:flex-wrap lg:justify-between lg:gap-2 lg:border-0 lg:pt-0 lg:text-left">
          <p className="lg:hidden">Plan together. Celebrate together.</p>
          <p className="hidden lg:block">Protected wedding workspaces</p>
          <Link
            href="/#faqs"
            className="hidden rounded hover:text-foreground lg:inline"
          >
            Help &amp; Support
          </Link>
        </footer>
      </main>

      {showSample && (
        <aside
          aria-label="Sample wedding invitation"
          className="hidden min-w-0 flex-col items-center justify-center gap-6 bg-linear-to-b from-primary-tint/70 to-background px-[var(--public-gutter)] py-12 text-center lg:flex"
        >
          <div className="editorial-surface w-full max-w-[25rem] rounded-t-[5rem] rounded-b-2xl border p-4 shadow-sm">
            <div className="flex flex-col items-center gap-4 rounded-t-[4rem] rounded-b-xl border border-accent/45 px-6 py-12">
              <p className="grid size-11 place-items-center rounded-full border border-accent/70 bg-background font-editorial text-lg text-primary">
                A&amp;M
              </p>
              <div className="space-y-1">
                <p className="text-xs tracking-widest text-muted-foreground uppercase">
                  Together with their families
                </p>
                <h2 className="section-title">
                  Aarav <em className="text-primary">&amp;</em> Meera
                </h2>
              </div>
              <div aria-hidden="true" className="h-px w-10 bg-accent/60" />
              <div className="space-y-1 text-sm">
                <time dateTime="2027-01-14">14 January 2027</time>
                <p className="text-muted-foreground">Jaipur, Rajasthan</p>
              </div>
              <p className="rounded-full bg-primary-tint px-3 py-1 text-xs font-medium text-primary">
                48 days to go
              </p>
            </div>
          </div>
          <p className="text-sm text-muted-foreground">
            Plan together. Celebrate together.
          </p>
        </aside>
      )}
    </div>
  );
}
