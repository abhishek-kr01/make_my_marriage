import { AuthEntry } from "@/features/auth/auth-entry";
import { ForgotPasswordForm } from "@/features/auth/recovery-form";

export const metadata = {
  title: "Forgot password | Make My Marriage",
};

export default function ForgotPasswordPage() {
  return (
    <AuthEntry>
      <ForgotPasswordForm />
    </AuthEntry>
  );
}
