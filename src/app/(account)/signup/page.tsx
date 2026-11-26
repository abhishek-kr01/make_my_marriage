import { AuthEntry, AuthHeading } from "@/features/auth/auth-entry";
import { AuthForm } from "@/features/auth/auth-form";

export const metadata = { title: "Create an account | Make My Marriage" };

export default function SignupPage() {
  return (
    <AuthEntry>
      <AuthHeading
        title="Create your account."
        description="Start planning your wedding with the people who matter most."
      />
      <AuthForm mode="signup" />
    </AuthEntry>
  );
}
