import "server-only";
import { authUnavailable } from "@/server/auth/auth-errors";
export function guestEmailConfig() {
  const { RESEND_API_KEY, GUEST_EMAIL_FROM, GUEST_EMAIL_KEY } = process.env;
  const dailyLimit = Number(process.env.GUEST_EMAIL_DAILY_LIMIT);
  const key = Buffer.from(GUEST_EMAIL_KEY ?? "", "base64url");
  if (
    !RESEND_API_KEY ||
    !GUEST_EMAIL_FROM ||
    !Number.isSafeInteger(dailyLimit) ||
    dailyLimit < 1 ||
    key.length !== 32
  )
    return null;
  return { apiKey: RESEND_API_KEY, from: GUEST_EMAIL_FROM, dailyLimit, key };
}
export function requireGuestEmail() {
  const config = guestEmailConfig();
  if (!config) throw authUnavailable();
  return config;
}
