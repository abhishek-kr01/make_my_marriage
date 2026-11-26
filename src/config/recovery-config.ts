import "server-only";
import { authUnavailable } from "@/server/auth/auth-errors";

export function recoveryConfig() {
  const { RESEND_API_KEY, RECOVERY_EMAIL_FROM, RECOVERY_EMAIL_KEY } =
    process.env;
  const dailyLimit = Number(process.env.RECOVERY_EMAIL_DAILY_LIMIT);
  const key = Buffer.from(RECOVERY_EMAIL_KEY ?? "", "base64url");
  if (
    !RESEND_API_KEY ||
    !RECOVERY_EMAIL_FROM ||
    key.length !== 32 ||
    !Number.isSafeInteger(dailyLimit) ||
    dailyLimit < 1
  ) {
    throw authUnavailable();
  }
  return {
    apiKey: RESEND_API_KEY,
    sender: RECOVERY_EMAIL_FROM,
    dailyLimit,
    key,
  };
}
