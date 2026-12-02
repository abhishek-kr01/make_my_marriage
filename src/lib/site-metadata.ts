import type { Metadata } from "next";

export const siteName = "Make My Marriage";
export const siteOrigin = "https://makemymarriage.poddarji.com";
export const siteDescription =
  "Plan your wedding in one shared workspace. Organize events, checklists and expenses, manage your guest list and RSVPs, and create a wedding website.";

export const publicPaths = [
  "/",
  "/about",
  "/support",
  "/privacy",
  "/terms",
  "/sample-wedding",
  "/website-themes/royal-traditional",
  "/website-themes/modern-minimal",
  "/website-themes/floral-romance",
] as const;

const sharingImage = {
  url: "/social-card-v1.png",
  width: 1200,
  height: 630,
  type: "image/png",
  alt: "Make My Marriage. Your wedding. Everything in place.",
};

export function publicMetadata({
  path,
  title = siteName,
  description = siteDescription,
}: {
  path: (typeof publicPaths)[number];
  title?: string;
  description?: string;
}): Metadata {
  return {
    title,
    description,
    alternates: { canonical: path },
    robots: { index: true, follow: true },
    openGraph: {
      type: "website",
      siteName,
      url: path,
      title,
      description,
      images: [sharingImage],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [{ url: sharingImage.url, alt: sharingImage.alt }],
    },
  };
}
