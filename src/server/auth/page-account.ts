import "server-only";
import { cookies } from "next/headers";
import { accessCookie } from "@/config/auth-config";
import { AuthError } from "./auth-errors";
import { currentAccount } from "@/server/modules/auth/auth-service";

export async function pageAccount() {
  const access = (await cookies()).get(accessCookie)?.value;
  if (!access) return null;
  try {
    return await currentAccount(access);
  } catch (error) {
    if (error instanceof AuthError && error.status === 401) return null;
    throw error;
  }
}
