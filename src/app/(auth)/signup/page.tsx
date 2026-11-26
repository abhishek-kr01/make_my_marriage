import { redirect } from "next/navigation";
import { AuthEntry, AuthHeading } from "@/features/auth/auth-entry";
import { AuthForm } from "@/features/auth/auth-form";
import { pageAccount } from "@/server/auth/page-account";
import { RestoreSession } from "@/features/auth/session-controls";

export const metadata = { title: "Create an account | Make My Marriage" };

export default async function SignupPage() {
  if (await pageAccount()) redirect("/welcome");
  return (
    <AuthEntry>
      <AuthHeading
        title="Create your account."
        description="Start planning your wedding with the people who matter most."
      />
      <RestoreSession guestForm={<AuthForm mode="signup" />} />
    </AuthEntry>
  );
}
