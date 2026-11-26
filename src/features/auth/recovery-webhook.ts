import "server-only";
import { Resend } from "resend";
import { z } from "zod";
import { AuthError, authUnavailable } from "./auth-errors";
import { authStore } from "./auth-store";

const eventSchema = z.object({
  type: z.enum([
    "email.delivered",
    "email.bounced",
    "email.complained",
    "email.failed",
    "email.suppressed",
  ]),
  created_at: z.iso.datetime({ offset: true }),
  data: z.object({ email_id: z.string().min(1).max(100) }),
});

export async function recordRecoveryEvent(payload: string, headers: Headers) {
  const webhookSecret = process.env.RESEND_WEBHOOK_SECRET;
  const apiKey = process.env.RESEND_API_KEY;
  if (!webhookSecret || !apiKey) throw authUnavailable();
  const id = headers.get("svix-id");
  const timestamp = headers.get("svix-timestamp");
  const signature = headers.get("svix-signature");
  if (!id || !timestamp || !signature)
    throw new AuthError(401, "INVALID_SIGNATURE", "Invalid webhook signature.");

  let webhook: unknown;
  try {
    webhook = new Resend(apiKey).webhooks.verify({
      payload,
      headers: { id, timestamp, signature },
      webhookSecret,
    });
  } catch {
    throw new AuthError(401, "INVALID_SIGNATURE", "Invalid webhook signature.");
  }
  const event = eventSchema.safeParse(webhook);
  if (!event.success) return;
  const providerEmailId = event.data.data.email_id;
  const { emailEvents } = await authStore();
  await emailEvents.updateOne(
    { _id: id },
    {
      $setOnInsert: {
        providerEmailId,
        status: event.data.type,
        eventAt: new Date(event.data.created_at),
        purgeAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      },
    },
    { upsert: true },
  );
  await applyRecoveryEvents(providerEmailId);
}

export async function applyRecoveryEvents(providerEmailId: string) {
  const { connection, emailEvents, resetDeliveries } = await authStore();
  await connection.transaction(async (session) => {
    if (!(await resetDeliveries.exists({ providerEmailId }).session(session)))
      return;
    const event = await emailEvents
      .findOne({ providerEmailId, applied: false })
      .sort({ eventAt: -1, _id: -1 })
      .session(session);
    if (!event) return;
    await resetDeliveries.updateOne(
      {
        providerEmailId,
        $or: [
          { deliveryEventAt: { $exists: false } },
          { deliveryEventAt: { $lte: event.eventAt } },
        ],
      },
      {
        $set: { deliveryStatus: event.status, deliveryEventAt: event.eventAt },
      },
      { session },
    );
    await emailEvents.updateMany(
      { providerEmailId, applied: false, eventAt: { $lte: event.eventAt } },
      { $set: { applied: true } },
      { session },
    );
  });
}

export async function reconcileRecoveryEvents() {
  const { emailEvents, resetDeliveries } = await authStore();
  const waiting = await emailEvents.aggregate<{ _id: string }>([
    { $match: { applied: false } },
    { $group: { _id: "$providerEmailId" } },
    {
      $lookup: {
        from: resetDeliveries.collection.name,
        localField: "_id",
        foreignField: "providerEmailId",
        as: "delivery",
      },
    },
    { $match: { "delivery.0": { $exists: true } } },
    { $limit: 10 },
    { $project: { _id: 1 } },
  ]);
  for (const event of waiting) await applyRecoveryEvents(event._id);
}
