import { GuestGallery } from "@/features/media/guest-gallery";

export const metadata = {
  title: "Shared wedding gallery | Make My Marriage",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};
export const dynamic = "force-dynamic";

export default async function SharedGalleryPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  return <GuestGallery token={(await params).token} />;
}
