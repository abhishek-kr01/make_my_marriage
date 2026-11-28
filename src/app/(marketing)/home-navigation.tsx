"use client";

import Link from "next/link";
import { useRef } from "react";
import { HomeGuestOnly, HomePlanningLink } from "./home-session";

const links = [
  { href: "#features", label: "Features" },
  { href: "#how-it-works", label: "How it works" },
  { href: "#templates", label: "Templates" },
  { href: "#faqs", label: "FAQs" },
];

export function HomeNavigation() {
  const mobileMenu = useRef<HTMLDetailsElement>(null);

  function closeMenu() {
    if (mobileMenu.current) mobileMenu.current.open = false;
  }

  return (
    <>
      <nav
        aria-label="Main navigation"
        className="hidden flex-wrap items-center gap-x-5 lg:flex xl:gap-x-8"
      >
        {links.map(({ href, label }) => (
          <a
            key={href}
            href={href}
            className="inline-flex min-h-11 items-center rounded text-sm font-medium text-muted-foreground hover:text-primary"
          >
            {label}
          </a>
        ))}
      </nav>
      <div className="flex max-w-full flex-wrap items-center gap-2">
        <HomeGuestOnly>
          <Link
            href="/login"
            className="inline-flex min-h-11 items-center rounded-md px-2 text-sm font-semibold whitespace-nowrap text-primary hover:bg-primary-tint sm:px-4"
          >
            Sign in
          </Link>
        </HomeGuestOnly>
        <HomePlanningLink className="hidden min-h-11 items-center rounded-md bg-primary px-4 text-center text-sm font-semibold text-primary-foreground hover:bg-primary-hover sm:inline-flex" />
        <details
          ref={mobileMenu}
          className="group lg:hidden"
          onKeyDown={(event) => {
            if (event.key === "Escape" && mobileMenu.current?.open) {
              mobileMenu.current.open = false;
              mobileMenu.current.querySelector("summary")?.focus();
            }
          }}
        >
          <summary className="grid size-11 cursor-pointer list-none place-items-center rounded-md border bg-card text-foreground [&::-webkit-details-marker]:hidden">
            <span className="sr-only">Menu</span>
            <svg
              aria-hidden="true"
              className="size-[18px]"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.75"
              strokeLinecap="round"
            >
              <path d="M5 6h14M5 12h14M5 18h14" />
            </svg>
          </summary>
          <nav
            aria-label="Mobile navigation"
            className="absolute inset-x-0 top-full hidden max-h-[70dvh] gap-1 overflow-y-auto border-b bg-background p-4 wrap-anywhere shadow-sm group-open:grid"
          >
            <HomePlanningLink
              className="flex min-h-11 items-center rounded px-3 text-sm font-semibold text-primary hover:bg-secondary sm:hidden"
              onNavigate={closeMenu}
            />
            {[
              ...links,
              { href: "#sample-wedding", label: "Sample wedding" },
            ].map(({ href, label }) => (
              <a
                key={href}
                href={href}
                className="flex min-h-11 items-center rounded px-3 text-sm font-medium text-foreground hover:bg-secondary"
                onClick={closeMenu}
              >
                {label}
              </a>
            ))}
          </nav>
        </details>
      </div>
    </>
  );
}
