import "server-only";
import { randomUUID } from "node:crypto";
import type { Types } from "mongoose";
import { Resend } from "resend";
import { classifySendFailure } from "@/server/integrations/resend/send-failure";
import { guestEmailConfig } from "@/config/guest-email-config";
import { decryptRecoveryToken } from "@/server/auth/recovery-secret";
import { isDuplicateKey } from "@/server/database/connection";
import { authStore } from "@/server/modules/auth/auth-store";
import { counterKey } from "@/server/modules/auth/auth-rate-limit";
import {
  weddingStore,
  withinWeddingRetention,
} from "@/server/modules/weddings/wedding-store";
import { guestStore } from "@/server/modules/guests/guest-store";
import {
  buildCampaign,
  guestEmailEligibility,
  invitationFingerprint,
} from "@/server/modules/guests/guest-campaigns";
import { previewInvitation } from "@/server/modules/guests/guest-invitations";
import { guestMailStore } from "@/server/modules/guests/guest-mail-store";
import { applyRecoveryEvents } from "./recovery-webhook";

export async function processGuestDelivery(
  campaignId?: Types.ObjectId,
  weddingId?: Types.ObjectId,
) {
  const config = guestEmailConfig();
  if (!config) return null;
  await buildCampaign(campaignId, weddingId);
  const { campaigns, connection, jobs, deliveries } = await guestMailStore();
  const { guests } = await guestStore();
  const { weddings } = await weddingStore();
  const { rateLimits } = await authStore();
  const now = new Date();
  const leaseOwner = randomUUID();
  const job = await jobs.findOneAndUpdate(
    {
      purpose: "GUEST_CAMPAIGN",
      ...(campaignId ? { campaignId } : {}),
      ...(weddingId ? { weddingId } : {}),
      $or: [
        { status: "PENDING", nextAttemptAt: { $lte: now } },
        { status: "PROCESSING", leaseUntil: { $lte: now } },
      ],
    },
    {
      $set: {
        status: "PROCESSING",
        leaseOwner,
        leaseUntil: new Date(now.getTime() + 30_000),
      },
      $inc: { leaseGeneration: 1 },
    },
    { sort: { nextAttemptAt: 1, _id: 1 }, returnDocument: "after" },
  );
  if (!job) return null;
  const claim = {
    _id: job._id,
    weddingId: job.weddingId,
    status: "PROCESSING" as const,
    leaseOwner,
    leaseGeneration: job.leaseGeneration,
  };
  const ref = { weddingId: job.weddingId, campaignId: job.campaignId };
  const target = { ...ref, _id: job.payload.deliveryIds[0] };
  const release = {
    $unset: { leaseOwner: "" as const, leaseUntil: "" as const },
  };
  async function finish(
    status: "ACCEPTED" | "SKIPPED" | "FAILED" | "UNKNOWN",
    reason?: string,
    providerEmailId?: string,
  ) {
    const at = new Date();
    await connection.transaction(async (session) => {
      const result = await jobs.updateOne(
        claim,
        {
          $set: {
            status:
              status === "ACCEPTED"
                ? "COMPLETED"
                : status === "FAILED"
                  ? "FAILED"
                  : status === "SKIPPED"
                    ? "CANCELLED"
                    : "NEEDS_REVIEW",
            finishedAt: at,
            dispatchState:
              status === "ACCEPTED"
                ? "CONFIRMED"
                : status === "UNKNOWN"
                  ? "UNKNOWN"
                  : "ATTEMPTED",
            ...(status !== "UNKNOWN"
              ? { purgeAt: new Date(at.getTime() + 90 * 86_400_000) }
              : {}),
          },
          ...release,
        },
        { session },
      );
      if (!result.matchedCount) return;
      await deliveries.updateOne(
        target,
        {
          $set: {
            status,
            updatedAt: at,
            ...(reason ? { failureCode: reason } : {}),
            ...(providerEmailId ? { providerEmailId, acceptedAt: at } : {}),
            ...(status !== "UNKNOWN"
              ? { purgeAt: new Date(at.getTime() + 90 * 86_400_000) }
              : {}),
          },
          ...(status !== "FAILED" ? { $unset: { encryptedPayload: "" } } : {}),
        },
        { session },
      );
      if (
        !(await jobs.findOne(
          { ...ref, status: { $in: ["PENDING", "PROCESSING"] } },
          { session, projection: { _id: 1 } },
        ))
      )
        await campaigns.updateOne(
          {
            _id: job!.campaignId,
            weddingId: job!.weddingId,
            status: { $in: ["READY", "RUNNING"] },
          },
          { $set: { completedAt: at, updatedAt: at } },
          { session },
        );
    });
    if (providerEmailId) await applyRecoveryEvents(providerEmailId);
    return status;
  }
  const defer = async (nextAttemptAt: Date, rejected = false) => {
    await connection.transaction(async (session) => {
      if (
        (
          await jobs.updateOne(
            claim,
            {
              $set: {
                status: "PENDING",
                nextAttemptAt,
                ...(rejected && { dispatchState: "NOT_STARTED" as const }),
              },
              $unset: {
                ...release.$unset,
                ...(rejected && { firstDispatchAt: "" as const }),
              },
            },
            { session },
          )
        ).matchedCount
      )
        await deliveries.updateOne(
          { ...target, status: "SENDING" },
          { $set: { status: "PENDING", updatedAt: new Date() } },
          { session },
        );
    });
    return "PENDING" as const;
  };
  const start = Math.floor(Date.now() / 86_400_000) * 86_400_000;
  const tomorrow = new Date(start + 86_400_000);
  const quota = [
    counterKey("guest-mail", "global", start),
    counterKey("wedding-mail", String(job.weddingId), start),
  ];
  for (const _id of quota)
    await rateLimits
      .updateOne(
        { _id },
        { $setOnInsert: { count: 0, expiresAt: tomorrow } },
        { upsert: true },
      )
      .catch((error: unknown) => {
        if (!isDuplicateKey(error)) throw error;
      });
  const prepared = await connection.transaction(async (session) => {
    if (
      !(await jobs.findOne(
        { ...claim, leaseUntil: { $gt: new Date() } },
        { session },
      ))
    )
      return { outcome: "LOST" as const };
    const campaign = await campaigns.findOne(
      { _id: job.campaignId, weddingId: job.weddingId },
      { session },
    );
    if (campaign?.status === "BUILDING")
      return { outcome: "BUILDING" as const };
    const wedding = await weddings
      .findOne({ _id: job.weddingId, lifecycle: "ACTIVE" })
      .session(session)
      .lean();
    const row = await deliveries.findOne(target, { session });
    if (
      !wedding ||
      !withinWeddingRetention(wedding) ||
      !campaign ||
      !["READY", "RUNNING"].includes(campaign.status) ||
      !row?.encryptedPayload ||
      !["PENDING", "SENDING"].includes(row.status)
    )
      return { outcome: "SKIPPED" as const };
    const guest = await guests.findOne(
      {
        weddingId: wedding._id,
        _id: row.guestId,
        invitationGeneration: row.credentialGeneration,
        email: row.recipientEmail,
      },
      { session },
    );
    if (
      !guest ||
      (await guestEmailEligibility(wedding, [guest], row.purpose, session)).get(
        String(guest._id),
      ) !== null
    )
      return { outcome: "SKIPPED" as const };
    if (
      invitationFingerprint(
        await previewInvitation(wedding, String(guest._id), session),
      ) !== row.invitationFingerprint
    )
      return { outcome: "SKIPPED" as const };
    if (
      job.attemptCount >= 3 ||
      (job.firstDispatchAt &&
        Date.now() - job.firstDispatchAt.getTime() > 23 * 3600000)
    )
      return { outcome: "UNKNOWN" as const };
    if (!job.quotaReservedAt || job.quotaReservedAt.getTime() < start) {
      const counters = await rateLimits
        .find({ _id: { $in: quota } })
        .session(session)
        .lean();
      const caps = [
        config.dailyLimit,
        wedding.limits?.dailyWeddingEmails ?? 500,
      ];
      if (
        Date.now() >= tomorrow.getTime() ||
        quota.some(
          (id, index) =>
            (counters.find((value) => value._id === id)?.count ??
              caps[index]) >= caps[index],
        )
      )
        return { outcome: "QUOTA" as const };
      await rateLimits.updateMany(
        { _id: { $in: quota } },
        { $inc: { count: 1 } },
        { session },
      );
    }
    await weddings.updateOne(
      { _id: wedding._id },
      { $inc: { membershipVersion: 1 } },
      { session },
    );
    await campaigns.updateOne(
      { _id: campaign._id, weddingId: wedding._id },
      { $set: { status: "RUNNING", updatedAt: new Date() } },
      { session },
    );
    await deliveries.updateOne(
      target,
      { $set: { status: "SENDING", updatedAt: new Date() } },
      { session },
    );
    await jobs.updateOne(
      claim,
      {
        $set: {
          dispatchState: "ATTEMPTED",
          firstDispatchAt: job.firstDispatchAt ?? new Date(),
          quotaReservedAt: new Date(),
        },
        $inc: { attemptCount: 1 },
      },
      { session },
    );
    return {
      outcome: "READY" as const,
      payload: row.encryptedPayload,
      email: row.recipientEmail,
    };
  });
  switch (prepared.outcome) {
    case "LOST":
      return null;
    case "BUILDING":
      return defer(new Date(Date.now() + 10_000));
    case "QUOTA":
      return defer(tomorrow);
    case "UNKNOWN":
      return finish("UNKNOWN", "NEEDS_REVIEW");
    case "SKIPPED":
      return finish(
        job.firstDispatchAt ? "UNKNOWN" : "SKIPPED",
        "RECIPIENT_UNAVAILABLE",
      );
    case "READY":
      break;
  }
  let message: { from: string; subject: string; html: string; text: string };
  try {
    message = JSON.parse(
      decryptRecoveryToken(prepared.payload, config.key, String(target._id)),
    );
  } catch {
    return finish(
      job.firstDispatchAt ? "UNKNOWN" : "FAILED",
      "PAYLOAD_UNAVAILABLE",
    );
  }
  let result;
  try {
    result = await new Resend(config.apiKey).emails.send(
      { ...message, to: prepared.email },
      {
        idempotencyKey: job.providerIdempotencyKey,
        signal: AbortSignal.timeout(5000),
      },
    );
  } catch {}
  if (result?.data) return finish("ACCEPTED", undefined, result.data.id);
  const failure = classifySendFailure(result?.error ?? undefined);
  if (failure.kind === "uncertain") return finish("UNKNOWN", failure.code);
  if (failure.kind === "permanent")
    return finish(job.firstDispatchAt ? "UNKNOWN" : "FAILED", failure.code);
  const rejected =
    job.dispatchState === "NOT_STARTED" &&
    (failure.kind === "daily" || failure.code === "PROVIDER_RATE_LIMIT");
  if (job.attemptCount + 1 >= 3)
    return finish(rejected ? "FAILED" : "UNKNOWN", failure.code);
  return defer(
    failure.kind === "daily"
      ? tomorrow
      : new Date(Date.now() + 20_000 * 2 ** job.attemptCount),
    rejected,
  );
}
