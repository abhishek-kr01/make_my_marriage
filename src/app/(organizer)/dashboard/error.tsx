"use client";

import Link from "next/link";

export default function DashboardError() {
  return (
    <main className="mx-auto max-w-lg space-y-4 px-4 py-16">
      <h1 className="font-editorial text-4xl">
        Unable to load your wedding overview
      </h1>
      <p className="text-muted-foreground">
        We couldn’t load the workspace summary. Try again in a moment.
      </p>
      <div className="flex flex-wrap items-center gap-4">
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="min-h-11 rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-primary-hover"
        >
          Retry loading overview
        </button>
        <Link
          href="/#faqs"
          className="text-sm font-semibold text-primary underline"
        >
          Help &amp; Support
        </Link>
      </div>
    </main>
  );
}
