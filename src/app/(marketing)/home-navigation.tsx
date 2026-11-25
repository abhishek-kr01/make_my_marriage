"use client";

import { useRef } from "react";

const links = [
  { href: "#features", label: "Features" },
  { href: "#how-it-works", label: "How it works" },
  { href: "#templates", label: "Templates" },
  { href: "#faqs", label: "FAQs" },
];

export function HomeNavigation() {
  const mobileMenu = useRef<HTMLDetailsElement>(null);

  return (
    <>
      <nav
        aria-label="Main navigation"
        className="hidden items-center gap-5 md:flex lg:gap-8"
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
      <div className="flex shrink-0 items-center gap-2">
        <a
          href="#sample-wedding"
          aria-label="Sample wedding"
          className="inline-flex min-h-10 items-center rounded-md bg-primary px-2.5 text-xs font-semibold whitespace-nowrap text-primary-foreground hover:bg-primary-hover md:min-h-11 md:px-5 md:text-sm"
        >
          <span className="md:hidden">Sample</span>
          <span className="hidden md:inline">Sample wedding</span>
        </a>
        <details
          ref={mobileMenu}
          className="md:hidden"
          onKeyDown={(event) => {
            if (event.key === "Escape" && mobileMenu.current?.open) {
              mobileMenu.current.open = false;
              mobileMenu.current.querySelector("summary")?.focus();
            }
          }}
        >
          <summary className="grid size-10 cursor-pointer list-none place-items-center rounded-md border bg-card text-foreground [&::-webkit-details-marker]:hidden">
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
            className="absolute inset-x-0 top-full grid gap-1 border-b bg-background p-4 shadow-sm"
          >
            {[
              ...links,
              { href: "#sample-wedding", label: "Sample wedding" },
            ].map(({ href, label }) => (
              <a
                key={href}
                href={href}
                className="flex min-h-11 items-center rounded px-3 text-sm font-medium text-foreground hover:bg-secondary"
                onClick={() => {
                  if (mobileMenu.current) mobileMenu.current.open = false;
                }}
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
