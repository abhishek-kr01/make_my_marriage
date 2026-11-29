import "server-only";
import { randomUUID } from "node:crypto";
import type { Types } from "mongoose";
import { AuthError } from "@/server/auth/auth-errors";
import { reserveRecoverySend } from "@/server/modules/auth/auth-rate-limit";
import { authStore } from "@/server/modules/auth/auth-store";
import { recoveryConfig } from "@/config/recovery-config";
import { sendRecoveryEmail } from "@/server/integrations/resend/resend-client";
import { classifySendFailure } from "@/server/integrations/resend/send-failure";
import { decryptRecoveryToken } from "@/server/auth/recovery-secret";

const maxAttempts = 3;

export async function processRecoveryDelivery(id?: Types.ObjectId) {
  const config = recoveryConfig();
  const { resetDeliveries, resetTokens, users } = await authStore();
  const now = new Date();
  const leaseId = randomUUID();
  const job = await resetDeliveries.findOneAndUpdate(
    {
      ...(id ? { _id: id } : {}),
      expiresAt: { $gt: now },
      $or: [
        { state: "PENDING", nextAttemptAt: { $lte: now } },
        { state: "PROCESSING", leaseUntil: { $lte: now } },
      ],
    },
    {
      $set: {
        state: "PROCESSING",
        leaseId,
        leaseUntil: new Date(now.getTime() + 30_000),
      },
      $inc: { attempts: 1 },
    },
    { returnDocument: "after", sort: { nextAttemptAt: 1 } },
  );
  if (!job) return null;

  const claim = { _id: job._id, state: "PROCESSING", leaseId } as const;
  async function finish(
    state: "ACCEPTED" | "SKIPPED" | "FAILED" | "NEEDS_REVIEW",
    providerEmailId?: string,
    failureCode?: string,
  ) {
    await resetDeliveries.updateOne(claim, {
      $set: {
        state,
        ...(providerEmailId ? { providerEmailId } : {}),
        ...(failureCode && { failureCode }),
      },
      $unset: { leaseId: "", leaseUntil: "", encryptedToken: "" },
    });
    return state;
  }

  const token = await resetTokens.findOne({
    _id: job._id,
    expiresAt: { $gt: new Date() },
    consumedAt: { $exists: false },
    revokedAt: { $exists: false },
  });
  if (
    !token ||
    !job.encryptedToken ||
    !(await users.exists({
      _id: token.userId,
      authVersion: token.authVersion,
      status: "ACTIVE",
      email: job.recipient,
    }))
  )
    return finish("SKIPPED");
  if (job.attempts > maxAttempts) return finish("NEEDS_REVIEW");

  let link: URL;
  try {
    const raw = decryptRecoveryToken(
      job.encryptedToken,
      config.key,
      job._id.toString(),
    );
    link = new URL("/reset-password", job.origin);
    link.hash = new URLSearchParams({ token: raw }).toString();
  } catch {
    return finish("FAILED");
  }

  try {
    if (!(await reserveRecoverySend(job._id, leaseId, config.dailyLimit)))
      return null;
  } catch (error) {
    if (error instanceof AuthError && error.status === 429)
      return finish(job.attempts > 1 ? "NEEDS_REVIEW" : "SKIPPED");
    throw error;
  }
  if (job.expiresAt <= new Date()) return finish("SKIPPED");

  let result;
  try {
    result = await sendRecoveryEmail({
      apiKey: config.apiKey,
      from: job.sender,
      to: job.recipient,
      link: link.toString(),
      deliveryId: job._id.toString(),
    });
  } catch {
    // A timeout can occur after acceptance. Retries reuse the same payload and key.
  }
  if (result?.data) return finish("ACCEPTED", result.data.id);
  const failure = classifySendFailure(result?.error ?? undefined);
  if (failure.kind === "uncertain")
    return finish("NEEDS_REVIEW", undefined, failure.code);
  if (failure.kind === "permanent" || failure.kind === "daily")
    return finish(
      job.attempts > 1 ? "NEEDS_REVIEW" : "FAILED",
      undefined,
      failure.code,
    );

  const nextAttemptAt = new Date(Date.now() + 20_000 * 2 ** (job.attempts - 1));
  if (job.attempts >= maxAttempts || nextAttemptAt >= job.expiresAt) {
    return finish("NEEDS_REVIEW", undefined, failure.code);
  }
  await resetDeliveries.updateOne(claim, {
    $set: { state: "PENDING", nextAttemptAt },
    $unset: { leaseId: "", leaseUntil: "" },
  });
  return "PENDING";
}

export async function discardExpiredRecoveryDeliveries() {
  const { resetDeliveries } = await authStore();
  const now = new Date();
  await resetDeliveries.updateMany(
    {
      expiresAt: { $lte: now },
      $or: [
        { state: "PENDING" },
        { state: "PROCESSING", leaseUntil: { $lte: now } },
      ],
    },
    {
      $set: { state: "NEEDS_REVIEW" },
      $unset: { encryptedToken: "", leaseUntil: "", leaseId: "" },
    },
  );
}
