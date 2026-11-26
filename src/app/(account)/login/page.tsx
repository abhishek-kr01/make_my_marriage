import { AuthEntry, AuthHeading } from "@/features/auth/auth-entry";
import { AuthForm } from "@/features/auth/auth-form";

export const metadata = { title: "Sign in | Make My Marriage" };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ reset?: string | string[] }>;
}) {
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
      <AuthForm mode="login" />
    </AuthEntry>
  );
}
