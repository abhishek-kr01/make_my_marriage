import "server-only";
import { randomUUID } from "node:crypto";
import type { Types } from "mongoose";
import { render } from "@react-email/render";
import { Resend } from "resend";
import { AuthError } from "./auth-errors";
import { reserveRecoverySend } from "./auth-rate-limit";
import { authStore } from "./auth-store";
import { recoveryConfig } from "./recovery-config";
import { RecoveryEmail } from "./recovery-email";
import { decryptRecoveryToken } from "./recovery-secret";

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
  ) {
    await resetDeliveries.updateOne(claim, {
      $set: { state, ...(providerEmailId ? { providerEmailId } : {}) },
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

  const html = await render(RecoveryEmail({ link: link.toString() }));
  const text = `Reset your Make My Marriage password: ${link}\n\nThis link expires 15 minutes after your request. Ignore this email if you didn’t request a password reset.`;
  try {
    await reserveRecoverySend(config.dailyLimit);
  } catch (error) {
    if (error instanceof AuthError && error.status === 429)
      return finish("SKIPPED");
    throw error;
  }
  if (job.expiresAt <= new Date()) return finish("SKIPPED");

  let result;
  try {
    result = await new Resend(config.apiKey).emails.send(
      {
        from: job.sender,
        to: job.recipient,
        subject: "Reset your Make My Marriage password",
        html,
        text,
      },
      {
        idempotencyKey: `password-reset/${job._id}`,
        signal: AbortSignal.timeout(5000),
      },
    );
  } catch {
    // A timeout can occur after acceptance. Retries reuse the same payload and key.
  }
  if (result?.data) return finish("ACCEPTED", result.data.id);
  const failure = result?.error;
  const retryable =
    !failure?.statusCode ||
    failure.statusCode >= 500 ||
    failure.statusCode === 429 ||
    failure.name === "concurrent_idempotent_requests";
  if (!retryable) return finish("FAILED");

  const nextAttemptAt = new Date(Date.now() + 20_000 * 2 ** (job.attempts - 1));
  if (job.attempts >= maxAttempts || nextAttemptAt >= job.expiresAt) {
    return finish("NEEDS_REVIEW");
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
