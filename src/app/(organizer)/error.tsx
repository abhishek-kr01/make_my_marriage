"use client";

import Link from "next/link";
import { primary, secondary } from "@/features/organizers/organizer-client";

export default function WorkspaceError() {
  return (
    <main className="mx-auto max-w-lg space-y-4 px-4 py-16">
      <h1 className="font-editorial text-4xl">
        Unable to load this workspace page
      </h1>
      <p className="text-muted-foreground">
        Check your connection and try again.
      </p>
      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          className={primary}
          onClick={() => window.location.reload()}
        >
          Try again
        </button>
        <Link href="/dashboard" className={secondary}>
          Back to overview
        </Link>
      </div>
    </main>
  );
}
