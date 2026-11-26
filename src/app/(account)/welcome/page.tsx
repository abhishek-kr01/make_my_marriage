import { cookies } from "next/headers";
import { AuthCard } from "@/features/auth/auth-card";
import { accessCookie } from "@/features/auth/auth-config";
import { AuthError } from "@/features/auth/auth-errors";
import { currentAccount } from "@/features/auth/auth-service";
import {
  RestoreSession,
  SignOutButton,
} from "@/features/auth/session-controls";

export const metadata = {
  title: "Organizer account | Make My Marriage",
  robots: { index: false },
  referrer: "no-referrer",
};

export default async function WelcomePage() {
  const access = (await cookies()).get(accessCookie)?.value;
  const account = await currentAccount(access).catch((error: unknown) => {
    if (error instanceof AuthError && error.status === 401) return null;
    throw error;
  });

  if (!account) {
    return (
      <AuthCard title="Organizer account">
        <RestoreSession />
      </AuthCard>
    );
  }

  return (
    <AuthCard title={`Welcome, ${account.user.name}`}>
      <p className="mt-4 text-sm/6 wrap-anywhere text-muted-foreground">
        Signed in as {account.user.email}. Wedding setup is coming next.
      </p>
      <SignOutButton />
    </AuthCard>
  );
}
