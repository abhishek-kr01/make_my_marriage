import Link from "next/link";
import type { ReactNode } from "react";
import { BrandMark } from "@/components/brand-mark";

export function PublicInfo({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <>
      <header className="border-b bg-card">
        <div className="public-container flex min-h-17 items-center justify-between gap-3">
          <Link
            href="/"
            className="flex min-h-11 items-center gap-2 font-semibold"
          >
            <BrandMark className="size-8 text-primary" />
            Make My Marriage
          </Link>
          <Link href="/support" className="text-sm text-primary underline">
            Help &amp; Support
          </Link>
        </div>
      </header>
      <main className="invitation-container space-y-5 py-8 sm:py-12">
        <h1 className="public-title">{title}</h1>
        <div className="max-w-3xl space-y-4 [&_p]:leading-relaxed">
          {children}
        </div>
      </main>
    </>
  );
}
