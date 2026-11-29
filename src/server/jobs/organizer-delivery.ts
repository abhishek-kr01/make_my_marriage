import "server-only";
import { randomUUID } from "node:crypto";
import { Resend } from "resend";
import type { Types } from "mongoose";
import { organizerEmailConfig } from "@/config/organizer-email-config";
import { decryptRecoveryToken } from "@/server/auth/recovery-secret";
import { isDuplicateKey } from "@/server/database/connection";
import { authStore } from "@/server/modules/auth/auth-store";
import { counterKey } from "@/server/modules/auth/auth-rate-limit";
import { classifySendFailure } from "@/server/integrations/resend/send-failure";
import {
  weddingStore,
  withinWeddingRetention,
} from "@/server/modules/weddings/wedding-store";
import {
  day,
  invitationRetentionMs,
} from "@/server/modules/organizers/organizer-invitations";
import {
  organizerStore,
  type OrganizerEmailPayload,
} from "@/server/modules/organizers/organizer-store";
import { applyRecoveryEvents } from "./recovery-webhook";

export async function expireOrganizerInvitations() {
  const { invitations } = await organizerStore();
  const now = new Date();
  const expired = await invitations
    .find(
      { status: "PENDING", expiresAt: { $lte: now } },
      { projection: { _id: 1 } },
    )
    .limit(100)
    .toArray();
  if (expired.length)
    await invitations.updateMany(
      {
        _id: { $in: expired.map((row) => row._id) },
        status: "PENDING",
        expiresAt: { $lte: now },
      },
      {
        $set: {
          status: "EXPIRED",
          updatedAt: now,
          purgeAt: new Date(now.getTime() + invitationRetentionMs),
        },
      },
    );
}

export async function processOrganizerDelivery(id?: Types.ObjectId) {
  const config = organizerEmailConfig();
  if (!config) return null;
  const { connection, jobs, invitations, deliveries } = await organizerStore();
  const { weddings } = await weddingStore();
  const { rateLimits } = await authStore();
  const now = new Date();
  const leaseOwner = randomUUID();
  const job = await jobs.findOneAndUpdate(
    {
      ...(id ? { _id: id } : {}),
      purpose: "ORGANIZER_INVITATION",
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
    { returnDocument: "after", sort: { nextAttemptAt: 1, _id: 1 } },
  );
  if (!job) return null;
  const previousDispatchState = job.dispatchState;
  const claim = {
    _id: job._id,
    status: "PROCESSING",
    leaseOwner,
    leaseGeneration: job.leaseGeneration,
  } as const;
  const deliveryId = job.payload.deliveryIds[0];
  const deliveryFilter = {
    _id: deliveryId,
    weddingId: job.weddingId,
    purpose: "ORGANIZER_INVITATION",
  } as const;
  const delivery = await deliveries.findOne(deliveryFilter);
  const releaseLease = { leaseOwner: "", leaseUntil: "" } as const;

  async function finish(
    status: "ACCEPTED" | "SKIPPED" | "FAILED" | "UNKNOWN",
    providerEmailId?: string,
    failureCode?: string,
  ) {
    await connection.transaction(async (session) => {
      const terminalAt = new Date();
      const retention =
        status === "UNKNOWN"
          ? {}
          : { purgeAt: new Date(terminalAt.getTime() + invitationRetentionMs) };
      const changed = await jobs.updateOne(
        claim,
        {
          $set: {
            status:
              status === "ACCEPTED"
                ? "COMPLETED"
                : status === "SKIPPED"
                  ? "CANCELLED"
                  : status === "UNKNOWN"
                    ? "NEEDS_REVIEW"
                    : "FAILED",
            dispatchState:
              status === "ACCEPTED"
                ? "CONFIRMED"
                : status === "UNKNOWN"
                  ? "UNKNOWN"
                  : previousDispatchState,
            finishedAt: terminalAt,
            ...retention,
          },
          $unset: releaseLease,
        },
        { session },
      );
      if (!changed.matchedCount) return;
      await deliveries.updateOne(
        deliveryFilter,
        {
          $set: {
            status,
            ...(failureCode && { failureCode }),
            ...retention,
            ...(providerEmailId
              ? { providerEmailId, acceptedAt: terminalAt }
              : {}),
          },
          $unset: {
            encryptedPayload: "",
            ...(!failureCode && { failureCode: "" as const }),
          },
        },
        { session },
      );
    });
    if (providerEmailId) await applyRecoveryEvents(providerEmailId);
    return status;
  }

  if (!delivery?.encryptedPayload) return finish("FAILED");
  if (
    job.attemptCount >= job.maxAttempts ||
    (job.firstDispatchAt &&
      Date.now() - job.firstDispatchAt.getTime() >= 23 * 60 * 60 * 1000)
  ) {
    return finish("UNKNOWN");
  }
  let body: OrganizerEmailPayload;
  try {
    body = JSON.parse(
      decryptRecoveryToken(
        delivery.encryptedPayload,
        config.key,
        deliveryId.toString(),
      ),
    ) as OrganizerEmailPayload;
  } catch {
    return finish(job.firstDispatchAt ? "UNKNOWN" : "FAILED");
  }

  const start = Math.floor(now.getTime() / day) * day;
  const nextDay = new Date(start + day);
  const quotas = [
    counterKey("organizer-mail", "global", start),
    counterKey("wedding-mail", job.weddingId.toString(), start),
  ];
  for (const _id of quotas) {
    await rateLimits
      .updateOne(
        { _id },
        { $setOnInsert: { count: 0, expiresAt: nextDay } },
        { upsert: true },
      )
      .catch((error: unknown) => {
        if (!isDuplicateKey(error)) throw error;
      });
  }
  const attempt = await connection.transaction(async (session) => {
    const dispatchTime = new Date();
    if (
      !(await jobs.findOne(
        { ...claim, leaseUntil: { $gt: dispatchTime } },
        { session },
      ))
    )
      return "lost" as const;
    const invitation = await invitations.findOne(
      {
        _id: delivery.organizerInvitationId,
        weddingId: job.weddingId,
        deliveryId,
        generation: delivery.credentialGeneration,
        status: "PENDING",
        expiresAt: { $gt: dispatchTime },
      },
      { session },
    );
    if (!invitation) return "invalid" as const;
    const wedding = await weddings
      .findOne({
        _id: job.weddingId,
        lifecycle: "ACTIVE",
        credentialVersion: invitation.credentialVersion,
      })
      .session(session)
      .lean();
    if (!wedding || !withinWeddingRetention(wedding)) return "invalid" as const;

    if (!job.quotaReservedAt || job.quotaReservedAt.getTime() < start) {
      const counters = await rateLimits
        .find({ _id: { $in: quotas } })
        .session(session)
        .lean();
      const limits = [
        config.dailyLimit,
        wedding.limits?.dailyWeddingEmails ?? 500,
      ];
      if (
        dispatchTime >= nextDay ||
        quotas.some(
          (key, index) =>
            (counters.find((row) => row._id === key)?.count ?? limits[index]) >=
            limits[index],
        )
      ) {
        return { deferredUntil: nextDay, expiresAt: invitation.expiresAt };
      }
      await rateLimits.updateMany(
        { _id: { $in: quotas } },
        { $inc: { count: 1 } },
        { session },
      );
    }
    // Fence eligibility against cancellation, resend and lifecycle changes.
    await invitations.updateOne(
      { _id: invitation._id },
      { $set: { lastDispatchAt: dispatchTime } },
      { session },
    );
    await weddings.updateOne(
      { _id: wedding._id },
      { $currentDate: { updatedAt: true } },
      { session, timestamps: false },
    );
    await jobs.updateOne(
      claim,
      {
        $inc: { attemptCount: 1 },
        $set: {
          dispatchState: "ATTEMPTED",
          firstDispatchAt: job.firstDispatchAt ?? dispatchTime,
          quotaReservedAt: dispatchTime,
        },
      },
      { session },
    );
    await deliveries.updateOne(
      deliveryFilter,
      { $set: { status: "SENDING" } },
      { session },
    );
    return { expiresAt: invitation.expiresAt };
  });
  if (attempt === "lost") return null;
  if (attempt === "invalid")
    return finish(job.firstDispatchAt ? "UNKNOWN" : "SKIPPED");

  async function defer(
    nextAttemptAt: Date,
    rejected = false,
    failureCode?: string,
  ) {
    await connection.transaction(async (session) => {
      const changed = await jobs.updateOne(
        claim,
        {
          $set: {
            status: "PENDING",
            nextAttemptAt,
            ...(rejected && { dispatchState: "NOT_STARTED" as const }),
          },
          $unset: {
            ...releaseLease,
            ...(rejected && { firstDispatchAt: "" as const }),
          },
        },
        { session },
      );
      if (changed.matchedCount)
        await deliveries.updateOne(
          { ...deliveryFilter, status: "SENDING" },
          { $set: { status: "PENDING", ...(failureCode && { failureCode }) } },
          { session },
        );
    });
    return "PENDING" as const;
  }

  if ("deferredUntil" in attempt && attempt.deferredUntil) {
    return attempt.deferredUntil < attempt.expiresAt
      ? defer(attempt.deferredUntil)
      : finish(job.firstDispatchAt ? "UNKNOWN" : "SKIPPED");
  }

  let response;
  try {
    response = await new Resend(config.apiKey).emails.send(
      { ...body, to: delivery.recipientEmail },
      {
        idempotencyKey: job.providerIdempotencyKey,
        signal: AbortSignal.timeout(5000),
      },
    );
  } catch {
    // The provider may have accepted the message before the response was lost.
  }
  if (response?.data) return finish("ACCEPTED", response.data.id);
  const failure = classifySendFailure(response?.error ?? undefined);
  if (failure.kind === "uncertain")
    return finish("UNKNOWN", undefined, failure.code);
  if (failure.kind === "permanent")
    return finish(
      job.firstDispatchAt ? "UNKNOWN" : "FAILED",
      undefined,
      failure.code,
    );
  const rejected =
    previousDispatchState === "NOT_STARTED" &&
    (failure.kind === "daily" || failure.code === "PROVIDER_RATE_LIMIT");
  const nextAttemptAt =
    failure.kind === "daily"
      ? nextDay
      : new Date(Date.now() + 20_000 * 2 ** job.attemptCount);
  if (
    job.attemptCount + 1 >= job.maxAttempts ||
    nextAttemptAt >= attempt.expiresAt
  )
    return finish(rejected ? "FAILED" : "UNKNOWN", undefined, failure.code);
  return defer(
    nextAttemptAt,
    rejected,
    failure.code === "PROVIDER_UNCONFIRMED" ? undefined : failure.code,
  );
}
