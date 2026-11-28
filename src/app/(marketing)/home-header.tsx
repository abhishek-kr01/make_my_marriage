"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";

export function HomeHeader({ children }: { children: ReactNode }) {
  const header = useRef<HTMLElement>(null);

  useLayoutEffect(() => {
    const element = header.current;
    if (!element) return;

    const root = document.documentElement;
    const updateHeight = () => {
      root.style.setProperty(
        "--home-header-height",
        `${element.getBoundingClientRect().height}px`,
      );
    };

    updateHeight();
    const observer = new ResizeObserver(updateHeight);
    observer.observe(element, { box: "border-box" });
    return () => {
      observer.disconnect();
      root.style.removeProperty("--home-header-height");
    };
  }, []);

  return (
    <header
      ref={header}
      className="home-header sticky top-0 z-40 border-b bg-background"
    >
      {children}
    </header>
  );
}
