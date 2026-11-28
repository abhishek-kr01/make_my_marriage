import { notFound } from "next/navigation";
import { WeddingWebsiteView } from "@/features/websites/wedding-website-view";
import { AuthError } from "@/server/auth/auth-errors";
import { publicWebsite } from "@/server/modules/websites/website-service";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Wedding website | Make My Marriage",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};
export default async function Page({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const site = await publicWebsite((await params).slug).catch(
    (error: unknown) => {
      if (error instanceof AuthError && error.status === 404) notFound();
      throw error;
    },
  );
  return (
    <main className="min-h-dvh">
      <WeddingWebsiteView site={site} />
    </main>
  );
}
