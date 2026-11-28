import { notFound } from "next/navigation";
import { WeddingWebsiteView } from "@/features/websites/wedding-website-view";
import { defaultSections, websiteThemes } from "@/shared/contracts/websites";
export const metadata = {
  title: "Wedding theme preview | Make My Marriage",
  robots: { index: false },
};
const pathKey = (previewUrl: string) => previewUrl.split("/").at(-1)!;
export function generateStaticParams() {
  return websiteThemes.map(({ previewUrl }) => ({
    theme: pathKey(previewUrl),
  }));
}
export default async function Preview({
  params,
}: {
  params: Promise<{ theme: string }>;
}) {
  const { theme: key } = await params;
  const theme = websiteThemes.find(
    (option) => pathKey(option.previewUrl) === key,
  );
  if (!theme) notFound();
  return (
    <main className="min-h-dvh">
      <WeddingWebsiteView
        today="2026-11-28"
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
        <p className="text-center text-sm font-semibold">
          {theme.name} · Theme preview
        </p>
      </WeddingWebsiteView>
    </main>
  );
}
