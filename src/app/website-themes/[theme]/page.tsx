import { notFound } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import { WeddingWebsiteView } from "@/features/websites/wedding-website-view";
import { defaultSections, websiteThemes } from "@/shared/contracts/websites";
import { publicMetadata } from "@/lib/site-metadata";

const themePaths = {
  ROYAL_TRADITIONAL: "/website-themes/royal-traditional",
  MODERN_MINIMAL: "/website-themes/modern-minimal",
  FLORAL_ROMANCE: "/website-themes/floral-romance",
} as const;

const samplePhotos = {
  ROYAL_TRADITIONAL: { name: "ceremony", shape: "rounded-t-4xl rounded-b-lg" },
  MODERN_MINIMAL: { name: "stationery", shape: "" },
  FLORAL_ROMANCE: { name: "mehendi", shape: "rounded-2xl" },
} as const;

const pathKey = (previewUrl: string) => previewUrl.split("/").at(-1)!;
type Props = { params: Promise<{ theme: string }> };

async function previewTheme(params: Props["params"]) {
  const { theme: key } = await params;
  const theme = websiteThemes.find(
    (option) => pathKey(option.previewUrl) === key,
  );
  if (!theme) notFound();
  return theme;
}

export async function generateMetadata({ params }: Props) {
  const theme = await previewTheme(params);
  return publicMetadata({
    path: themePaths[theme.key],
    title: `${theme.name} Wedding Website Template | Make My Marriage`,
    description: `${theme.description} Explore this sample wedding website template with ceremony details, a wedding date and a welcome message.`,
  });
}
export function generateStaticParams() {
  return websiteThemes.map(({ previewUrl }) => ({
    theme: pathKey(previewUrl),
  }));
}
export default async function Preview({ params }: Props) {
  const theme = await previewTheme(params);
  const photo = samplePhotos[theme.key];
  return (
    <main className="min-h-dvh">
      <WeddingWebsiteView
        today="2026-11-28"
        sampleCover={
          <div
            className={`relative mt-6 aspect-[2/1] max-w-2xl overflow-hidden border border-[var(--site-border)] bg-[var(--site-surface)] ${photo.shape} ${theme.key === "MODERN_MINIMAL" ? "" : "mx-auto"}`}
          >
            <Image
              src={`/wedding-editorial/${photo.name}.webp`}
              alt=""
              fill
              sizes="(min-width: 800px) 672px, (min-width: 480px) 84vw, 78vw"
              className="object-cover"
              loading="eager"
            />
          </div>
        }
        site={{
          slug: "theme-preview",
          theme: theme.key,
          weddingTitle: "Aarav & Meera",
          couple: { partnerOneName: "Aarav", partnerTwoName: "Meera" },
          weddingDate: "2027-01-14",
          timezone: "Asia/Kolkata",
          welcomeMessage:
            "Join us for a celebration with our families and friends.",
          sections: { ...defaultSections, countdown: false, rsvp: false },
          events: [
            {
              id: "ceremony",
              name: "Wedding ceremony",
              localStartDate: "2027-01-14",
              status: "SCHEDULED",
            },
            {
              id: "reception",
              name: "Reception",
              localStartDate: "2027-01-15",
              status: "SCHEDULED",
            },
          ],
          livestreams: [],
          rsvpAvailable: false,
          galleryAvailable: false,
        }}
      >
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b pb-2">
          <div>
            <p className="text-sm font-semibold">
              {theme.name} · Theme preview
            </p>
            <p className="text-sm text-muted-foreground">{theme.description}</p>
          </div>
          <Link
            href="/#templates"
            className="inline-flex min-h-11 items-center text-sm font-semibold text-primary underline-offset-4 hover:underline"
          >
            Explore wedding website themes
          </Link>
        </div>
      </WeddingWebsiteView>
    </main>
  );
}
