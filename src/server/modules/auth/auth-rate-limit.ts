import "server-only";
import { createHmac } from "node:crypto";
import type { Types } from "mongoose";
import { authConfig } from "@/config/auth-config";
import { AuthError } from "@/server/auth/auth-errors";
import { isDuplicateKey } from "@/server/database/connection";
import { authStore } from "./auth-store";

const windowMs = 60_000;

export function counterKey(
  operation: string,
  scope: string,
  windowStart: number,
) {
  return createHmac("sha256", authConfig().accessKey)
    .update(JSON.stringify([operation, scope, windowStart]))
    .digest("hex");
}

function rateLimited(windowEnd: number) {
  return new AuthError(
    429,
    "RATE_LIMITED",
    "Too many attempts. Please wait and try again.",
    Math.max(1, Math.ceil((windowEnd - Date.now()) / 1000)),
  );
}

export async function consume(
  operation: string,
  scope: string,
  limit: number,
  duration = windowMs,
) {
  const now = Date.now();
  const windowStart = Math.floor(now / duration) * duration;
  const windowEnd = windowStart + duration;
  const key = counterKey(operation, scope, windowStart);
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
    if (!retry.matchedCount) throw rateLimited(windowEnd);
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

export async function reserveRecoverySend(
  deliveryId: Types.ObjectId,
  leaseId: string,
  dailyLimit: number,
) {
  const day = 24 * 60 * windowMs;
  const start = Math.floor(Date.now() / day) * day;
  const end = start + day;
  const _id = counterKey("recovery-email", "global", start);
  const quotaWindowStart = new Date(start);
  const { connection, rateLimits, resetDeliveries } = await authStore();

  // Initialize outside the transaction so concurrent first sends can share the counter.
  await rateLimits
    .updateOne(
      { _id },
      { $setOnInsert: { count: 0, expiresAt: new Date(end) } },
      { upsert: true },
    )
    .catch((error: unknown) => {
      if (!isDuplicateKey(error)) throw error;
    });

  return connection.transaction(async (session) => {
    const now = new Date();
    if (now.getTime() >= end) throw rateLimited(end);
    const claim = {
      _id: deliveryId,
      state: "PROCESSING",
      leaseId,
      expiresAt: { $gt: now },
      leaseUntil: { $gt: now },
    } as const;
    const reserved = await resetDeliveries.updateOne(
      { ...claim, quotaWindowStart: { $ne: quotaWindowStart } },
      { $set: { quotaWindowStart } },
      { session },
    );
    if (!reserved.matchedCount) {
      return Boolean(
        await resetDeliveries
          .exists({ ...claim, quotaWindowStart })
          .session(session),
      );
    }
    const counter = await rateLimits.updateOne(
      { _id, count: { $lt: dailyLimit } },
      { $inc: { count: 1 } },
      { session },
    );
    if (!counter.matchedCount) throw rateLimited(end);
    return true;
  });
}
