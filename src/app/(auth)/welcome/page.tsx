import { AuthCard } from "@/features/auth/auth-card";
import { pageAccount } from "@/server/auth/page-account";
import {
  ProtectedSession,
  RestoreSession,
  SignOutButton,
} from "@/features/auth/session-controls";

export const metadata = {
  title: "Organizer account | Make My Marriage",
  robots: { index: false },
  referrer: "no-referrer",
};

export default async function WelcomePage() {
  const account = await pageAccount();

  if (!account) {
    return (
      <AuthCard title="Organizer account">
        <RestoreSession />
      </AuthCard>
    );
  }

  return (
    <ProtectedSession>
      <AuthCard title={`Welcome, ${account.user.name}`}>
        <p className="mt-4 text-sm/6 wrap-anywhere text-muted-foreground">
          Signed in as {account.user.email}. Wedding setup is coming next.
        </p>
        <SignOutButton />
      </AuthCard>
    </ProtectedSession>
  );
}
