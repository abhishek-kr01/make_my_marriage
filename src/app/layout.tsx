import type { Metadata } from "next";
import localFont from "next/font/local";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";
import { Notifications } from "@/components/notifications";
import { RegisterApp } from "@/features/support/install-app";

import "./globals.css";

const geist = localFont({
  src: "./fonts/geist-variable.woff2",
  variable: "--font-geist",
  weight: "100 900",
  display: "swap",
});

const fraunces = localFont({
  src: "./fonts/fraunces-latin.woff2",
  variable: "--font-fraunces",
  weight: "100 900",
  display: "swap",
  preload: false,
  adjustFontFallback: "Times New Roman",
});

export const metadata: Metadata = {
  title: "Make My Marriage",
  description: "Plan together. Celebrate together.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={cn(geist.variable, fraunces.variable)}>
      <body>
        {children}
        <Notifications />
        <RegisterApp />
      </body>
    </html>
  );
}
