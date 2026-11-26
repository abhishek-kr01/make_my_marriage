import "server-only";
import { createHmac } from "node:crypto";
import { authConfig } from "@/config/auth-config";
import { AuthError } from "@/server/auth/auth-errors";
import { isDuplicateKey } from "@/server/database/connection";
import { authStore } from "./auth-store";

const windowMs = 60_000;

async function consume(
  operation: string,
  scope: string,
  limit: number,
  duration = windowMs,
) {
  const now = Date.now();
  const windowStart = Math.floor(now / duration) * duration;
  const windowEnd = windowStart + duration;
  const key = createHmac("sha256", authConfig().accessKey)
    .update(JSON.stringify([operation, scope, windowStart]))
    .digest("hex");
  const { rateLimits } = await authStore();

  const filter = { _id: key, count: { $lt: limit } };
  const change = {
    $inc: { count: 1 },
    $setOnInsert: { expiresAt: new Date(windowEnd) },
  };
  try {
    await rateLimits.updateOne(filter, change, { upsert: true });
  } catch (error) {
    if (!isDuplicateKey(error)) throw error;
    const retry = await rateLimits.updateOne(filter, change);
    if (!retry.matchedCount) {
      throw new AuthError(
        429,
        "RATE_LIMITED",
        "Too many attempts. Please wait and try again.",
        Math.max(1, Math.ceil((windowEnd - Date.now()) / 1000)),
      );
    }
  }
}

export async function limitCredentials(
  operation: "login" | "signup",
  email: string,
) {
  await consume(operation, "global", operation === "login" ? 180 : 30);
  await consume(operation, email, operation === "login" ? 10 : 5);
}

export function limitRefresh(sessionId: string) {
  return consume("refresh", sessionId, 12);
}

export async function limitRecoveryRequest(email: string) {
  await consume("forgot-password", "global", 40);
  await consume("forgot-password", email, 3, 15 * windowMs);
}

export async function limitResetAttempt(
  operation: "check" | "reset",
  digest: string,
) {
  await consume(`password-${operation}`, "global", 120);
  await consume(`password-${operation}`, digest, 12);
}

export function reserveRecoverySend(dailyLimit: number) {
  return consume("recovery-email", "global", dailyLimit, 24 * 60 * windowMs);
}
