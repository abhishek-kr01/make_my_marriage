import { AuthEntry } from "@/features/auth/auth-entry";
import { ResetPasswordForm } from "@/features/auth/recovery-form";

export const metadata = {
  title: "Reset password | Make My Marriage",
  referrer: "no-referrer",
  robots: { index: false },
};

export default function ResetPasswordPage() {
  return (
    <AuthEntry>
      <ResetPasswordForm />
    </AuthEntry>
  );
}
