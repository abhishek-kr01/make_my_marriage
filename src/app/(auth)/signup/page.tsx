import { redirect } from "next/navigation";
import { AuthEntry, AuthHeading } from "@/features/auth/auth-entry";
import { AuthForm } from "@/features/auth/auth-form";
import { pageAccount } from "@/server/auth/page-account";
import { RestoreSession } from "@/features/auth/session-controls";

export const metadata = { title: "Create an account | Make My Marriage" };

export default async function SignupPage() {
  const account = await pageAccount();
  if (account) redirect(account.membership ? "/dashboard" : "/welcome");
  return (
    <AuthEntry>
      <AuthHeading
        title="Start planning together."
        description="Create your organizer account to set up your wedding workspace."
      />
      <RestoreSession guestForm={<AuthForm mode="signup" />} />
    </AuthEntry>
  );
}
