import Link from "next/link";
import type { ReactNode } from "react";
import { BrandMark } from "@/components/brand-mark";
import { SkipLink } from "@/components/skip-link";

export function PublicInfo({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <>
      <SkipLink />
      <header className="border-b bg-card">
        <div className="public-container flex min-h-16 flex-wrap items-center justify-between gap-x-4 py-2 md:min-h-18">
          <Link
            href="/"
            className="flex min-h-11 min-w-0 items-center gap-2 font-semibold"
          >
            <BrandMark className="size-8 shrink-0 text-primary" />
            <span className="wrap-anywhere">Make My Marriage</span>
          </Link>
          <Link
            href="/support"
            aria-current={title === "Help & Support" ? "page" : undefined}
            className="inline-flex min-h-11 items-center text-sm text-primary underline"
          >
            Help &amp; Support
          </Link>
        </div>
      </header>
      <main
        id="main-content"
        tabIndex={-1}
        className="public-container max-w-(--focused-content) space-y-6 py-8 sm:space-y-8 sm:py-12"
      >
        <header className="editorial-surface rounded-2xl border px-5 py-6 sm:px-8 sm:py-8">
          <h1 className="public-title">{title}</h1>
        </header>
        <div className="space-y-5 leading-relaxed [&_p]:reading-measure">
          {children}
        </div>
      </main>
    </>
  );
}
