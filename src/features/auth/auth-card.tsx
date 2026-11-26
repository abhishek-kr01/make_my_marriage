import Link from "next/link";
import type { ReactNode } from "react";

export function AuthCard({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <main className="mx-auto grid min-h-dvh max-w-lg content-center gap-5 px-5 py-12 sm:px-8">
      <Link
        href="/"
        className="w-fit rounded text-sm font-semibold text-primary hover:underline"
      >
        Make My Marriage
      </Link>
      <section
        aria-labelledby="account-heading"
        className="rounded-2xl border bg-card p-6 shadow-sm sm:p-8"
      >
        <h1
          id="account-heading"
          className="font-editorial text-3xl font-medium wrap-anywhere tracking-tight sm:text-4xl"
        >
          {title}
        </h1>
        {children}
      </section>
    </main>
  );
}
