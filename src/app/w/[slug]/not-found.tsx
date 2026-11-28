import { BrandMark } from "@/components/brand-mark";
export default function NotFound() {
  return (
    <main className="mx-auto max-w-md space-y-4 px-5 py-20 text-center">
      <BrandMark className="mx-auto size-10 text-primary" />
      <h1 className="font-editorial text-4xl">Wedding website unavailable</h1>
      <p>
        If you received a personal invitation, open the website from that
        invitation.
      </p>
    </main>
  );
}
