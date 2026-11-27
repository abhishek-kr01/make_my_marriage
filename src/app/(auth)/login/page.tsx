import { redirect } from "next/navigation";
import { AuthEntry, AuthHeading } from "@/features/auth/auth-entry";
import { AuthForm } from "@/features/auth/auth-form";
import { pageAccount } from "@/server/auth/page-account";
import { RestoreSession } from "@/features/auth/session-controls";

export const metadata = { title: "Sign in | Make My Marriage" };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ reset?: string | string[] }>;
}) {
  const account = await pageAccount();
  if (account) redirect(account.membership ? "/dashboard" : "/welcome");
  const { reset } = await searchParams;
  return (
    <AuthEntry>
      <AuthHeading
        title="Welcome back."
        description="Your big day is coming together. Let’s pick up where you left off."
      />
      {reset === "success" && (
        <p
          role="status"
          className="rounded-md border border-primary/20 bg-primary-tint p-3 text-sm text-primary"
        >
          Password updated. Sign in with your new password.
        </p>
      )}
      <RestoreSession guestForm={<AuthForm mode="login" />} />
    </AuthEntry>
  );
}
