import "server-only";
import { authUnavailable } from "@/server/auth/auth-errors";

export function optionalRecoveryConfig() {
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
    return null;
  }
  return {
    apiKey: RESEND_API_KEY,
    sender: RECOVERY_EMAIL_FROM,
    dailyLimit,
    key,
  };
}

export function recoveryConfig() {
  const config = optionalRecoveryConfig();
  if (!config) throw authUnavailable();
  return config;
}
