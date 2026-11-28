import "server-only";
import { authUnavailable } from "@/server/auth/auth-errors";

export function organizerEmailConfig() {
  const { RESEND_API_KEY, ORGANIZER_EMAIL_FROM, ORGANIZER_EMAIL_KEY } =
    process.env;
  const key = Buffer.from(ORGANIZER_EMAIL_KEY ?? "", "base64url");
  const dailyLimit = Number(process.env.ORGANIZER_EMAIL_DAILY_LIMIT);
  if (
    !RESEND_API_KEY ||
    !ORGANIZER_EMAIL_FROM ||
    key.length !== 32 ||
    !Number.isSafeInteger(dailyLimit) ||
    dailyLimit < 1
  )
    return null;
  return {
    apiKey: RESEND_API_KEY,
    sender: ORGANIZER_EMAIL_FROM,
    key,
    dailyLimit,
  };
}

export function requireOrganizerEmailConfig() {
  const config = organizerEmailConfig();
  if (!config) throw authUnavailable();
  return config;
}
