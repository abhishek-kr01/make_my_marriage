import "server-only";
import { createHash } from "node:crypto";
import { Types, type ClientSession } from "mongoose";
import { requireGuestEmail } from "@/config/guest-email-config";
import type { SessionIdentity } from "@/server/auth/auth-tokens";
import {
  decryptRecoveryToken,
  encryptRecoveryToken,
} from "@/server/auth/recovery-secret";
import { organizerMutation } from "@/server/modules/organizers/organizer-members";
import { requireWeddingAccess } from "@/server/modules/weddings/wedding-access";
import {
  weddingStore,
  type WeddingRecord,
} from "@/server/modules/weddings/wedding-store";
import { planningConflict } from "@/server/modules/planning/planning-read";
import { planningId } from "@/server/modules/planning/planning-store";
import { guestEmail } from "@/server/integrations/resend/guest-email";
import {
  deliveryStates,
  type CampaignDto,
  type CampaignInput,
  type CampaignPreview,
  type CampaignType,
  type CampaignState,
  type DeliveryState,
} from "@/shared/contracts/guest-mail";
import {
  activeExpiry,
  eligibleGuestEvents,
  findGuest,
  guestMissing,
  guestStore,
  type GuestRow,
} from "./guest-store";
import { invitationLink, previewInvitation } from "./guest-invitations";
import {
  guestMailStore,
  type Campaign,
  type CampaignDelivery,
  type CampaignJob,
} from "./guest-mail-store";

export async function guestEmailEligibility(
  wedding: WeddingRecord,
  rows: GuestRow[],
  type: CampaignType,
  session?: ClientSession,
  previewDrafts = false,
) {
  const { credentials } = await guestStore();
  const { deliveries } = await guestMailStore();
  const suppressed = new Set(
    await deliveries.distinct(
      "recipientEmail",
      {
        weddingId: wedding._id,
        recipientEmail: {
          $in: rows.flatMap((row) => (row.email ? [row.email] : [])),
        },
        status: "BOUNCED",
      },
      { session },
    ),
  );
  const issued = await credentials
    .find(
      {
        weddingId: wedding._id,
        guestId: { $in: rows.map((row) => row._id) },
        status: "ISSUED",
        credentialVersion: wedding.credentialVersion,
        ...activeExpiry(new Date()),
      },
      { session },
    )
    .toArray();
  const generations = new Map(
    issued.map((row) => [String(row.guestId), row.generation]),
  );
  const events = new Set(
    (
      await eligibleGuestEvents(
        wedding._id,
        rows.flatMap((row) => row.invitedEventIds),
        session,
      )
    ).map((row) => String(row._id)),
  );
  return new Map(
    rows.map((row) => {
      const invitationReason = !row.email
        ? "EMAIL_REQUIRED"
        : suppressed.has(row.email)
          ? "ADDRESS_SUPPRESSED"
          : !row.invitedEventIds.some((id) => events.has(String(id)))
            ? "EVENT_UNAVAILABLE"
            : previewDrafts && row.invitationState === "DRAFT"
              ? "READY_TO_ISSUE"
              : row.invitationState !== "ISSUED" ||
                  row.invitationGeneration !== generations.get(String(row._id))
                ? "INVITATION_UNAVAILABLE"
                : null;
      if (invitationReason || type !== "RSVP_REMINDER")
        return [String(row._id), invitationReason];
      const deadline = wedding.settings?.rsvpDeadlineAt;
      return [
        String(row._id),
        row.remindersOptedOutAt
          ? "REMINDERS_OPTED_OUT"
          : row.rsvp.status !== "PENDING"
            ? "RSVP_ALREADY_RECORDED"
            : deadline && deadline <= new Date()
              ? "RSVP_DEADLINE_PASSED"
              : null,
      ];
    }),
  );
}
export function invitationFingerprint(
  invitation: Awaited<ReturnType<typeof previewInvitation>>,
) {
  const {
    recipientName,
    weddingTitle,
    events,
    invitationMessage,
    rsvpDeadlineAt,
  } = invitation;
  return createHash("sha256")
    .update(
      JSON.stringify([
        recipientName,
        weddingTitle,
        events,
        invitationMessage,
        rsvpDeadlineAt,
      ]),
    )
    .digest("hex");
}
async function selection(
  wedding: WeddingRecord,
  input: CampaignInput,
  session?: ClientSession,
) {
  const { guests } = await guestStore();
  const ids =
    input.selection.mode === "SELECTED"
      ? [...new Set(input.selection.guestIds)].map(planningId)
      : null;
  const rows = await guests
    .find(
      { weddingId: wedding._id, ...(ids ? { _id: { $in: ids } } : {}) },
      { session },
    )
    .sort({ _id: 1 })
    .toArray();
  if (ids && rows.length !== ids.length) throw guestMissing();
  return rows;
}
async function campaignSendStatus(
  wedding: WeddingRecord,
  rows: GuestRow[],
  type: CampaignType,
  session?: ClientSession,
) {
  const recipients = rows.flatMap((row) =>
    row.email
      ? [
          {
            guestId: row._id,
            recipientEmail: row.email,
            credentialGeneration: row.invitationGeneration,
          },
        ]
      : [],
  );
  const building = new Set<string>();
  const latest = new Map<
    string,
    { id: string; status: DeliveryState; sentAt: Date }
  >();
  if (!recipients.length) return { building, latest };
  const { campaigns, deliveries } = await guestMailStore();
  const pending = await campaigns
    .find(
      {
        weddingId: wedding._id,
        type,
        status: "BUILDING",
        guestIds: { $in: recipients.map((row) => row.guestId) },
      },
      { session, projection: { guestIds: 1, buildCursor: 1 } },
    )
    .toArray();
  for (const campaign of pending)
    for (const id of campaign.guestIds.slice(campaign.buildCursor))
      building.add(String(id));

  const history = await deliveries
    .aggregate<{
      _id: Types.ObjectId;
      id: Types.ObjectId;
      status: DeliveryState;
      sentAt: Date;
    }>(
      [
        {
          $match: {
            weddingId: wedding._id,
            purpose: type,
            status: { $ne: "SKIPPED" },
            $or: recipients,
          },
        },
        { $sort: { createdAt: -1, _id: -1 } },
        {
          $group: {
            _id: "$guestId",
            id: { $first: "$_id" },
            status: { $first: "$status" },
            sentAt: { $first: { $ifNull: ["$acceptedAt", "$createdAt"] } },
          },
        },
      ],
      { session },
    )
    .toArray();
  for (const row of history)
    latest.set(String(row._id), {
      id: String(row.id),
      status: row.status,
      sentAt: row.sentAt,
    });
  return { building, latest };
}

const resendable = (status?: DeliveryState) =>
  status === "ACCEPTED" || status === "DELIVERED";

function sendBlock(building: boolean, status?: DeliveryState) {
  if (building || status === "PENDING" || status === "SENDING")
    return "EMAIL_IN_PROGRESS";
  if (status === "UNKNOWN") return "EMAIL_NEEDS_REVIEW";
  if (status === "FAILED") return "EMAIL_FAILED";
  if (status) return "ALREADY_EMAILED";
  return null;
}
const reminderCooldownMs = 24 * 60 * 60 * 1000;
function recipientHash(rows: GuestRow[]) {
  return createHash("sha256")
    .update(
      JSON.stringify(
        rows.map((row) => [
          String(row._id),
          row.email ?? null,
          row.invitationGeneration,
        ]),
      ),
    )
    .digest("hex");
}
function reminderBlock(
  building: boolean,
  delivery?: { status: DeliveryState; sentAt: Date },
) {
  const reason = sendBlock(building, delivery?.status);
  if (reason !== "ALREADY_EMAILED") return reason;
  return delivery && Date.now() - delivery.sentAt.getTime() < reminderCooldownMs
    ? "REMINDER_RECENT"
    : null;
}

export async function previewCampaign(
  userId: string,
  input: CampaignInput,
): Promise<CampaignPreview> {
  const { wedding } = await requireWeddingAccess(userId);
  const rows = await selection(wedding, input);
  const bulkAllowed = Boolean(wedding.settings?.bulkEmailEnabled);
  const guideIssuance =
    bulkAllowed &&
    input.type === "GUEST_INVITATION" &&
    (input.selection.mode === "ALL_ELIGIBLE" || rows.length > 1);
  const eligible = await guestEmailEligibility(
    wedding,
    rows,
    input.type,
    undefined,
    guideIssuance,
  );
  let individual: CampaignPreview["individual"];
  const { building, latest } = await campaignSendStatus(
    wedding,
    rows,
    input.type,
  );
  const row = rows[0];
  if (row && rows.length === 1 && input.selection.mode === "SELECTED") {
    const id = String(row._id);
    const latestDelivery = latest.get(id);
    individual = {
      recipientEmail: row.email ?? undefined,
      invitationGeneration: row.invitationGeneration,
      latestDelivery: latestDelivery && {
        id: latestDelivery.id,
        status: latestDelivery.status,
      },
      canResend:
        input.type === "GUEST_INVITATION" &&
        !eligible.get(id) &&
        !building.has(id) &&
        resendable(latestDelivery?.status),
    };
  }
  for (const [id, reason] of eligible)
    if (!reason)
      eligible.set(
        id,
        input.type === "RSVP_REMINDER"
          ? reminderBlock(building.has(id), latest.get(id))
          : sendBlock(building.has(id), latest.get(id)?.status),
      );
  const reasons: Record<string, number> = {};
  const draftGuestIds: string[] = [];
  for (const [id, reason] of eligible) {
    if (reason === "READY_TO_ISSUE") draftGuestIds.push(id);
    else if (reason) reasons[reason] = (reasons[reason] ?? 0) + 1;
  }
  const skipped = Object.values(reasons).reduce((sum, count) => sum + count, 0);
  return {
    selected: rows.length,
    eligible: rows.length - skipped - draftGuestIds.length,
    draftGuestIds,
    skipped,
    reasons,
    bulkAllowed,
    reviewedRecipientHash: recipientHash(
      rows.filter((row) => !eligible.get(String(row._id))),
    ),
    individual,
    recipients: rows.map((row) => ({
      id: String(row._id),
      name: row.name,
      email: row.email,
      phone: row.phone,
      category: row.category,
      familySide: row.familySide,
      reason: eligible.get(String(row._id)) ?? null,
    })),
  };
}

export async function campaignDto(campaign: Campaign): Promise<CampaignDto> {
  const { deliveries, jobs } = await guestMailStore();
  const scoped = { campaignId: campaign._id, weddingId: campaign.weddingId };
  const [outcomes, next] = await Promise.all([
    deliveries
      .aggregate<{ _id: DeliveryState; count: number; withPayload: number }>([
        { $match: scoped },
        {
          $group: {
            _id: "$status",
            count: { $sum: 1 },
            withPayload: {
              $sum: {
                $cond: [{ $ifNull: ["$encryptedPayload", false] }, 1, 0],
              },
            },
          },
        },
      ])
      .toArray(),
    jobs.findOne(
      { ...scoped, status: "PENDING" },
      { sort: { nextAttemptAt: 1 }, projection: { nextAttemptAt: 1 } },
    ),
  ]);
  const counts = Object.fromEntries(
    deliveryStates.map((status) => [
      status,
      outcomes.find((row) => row._id === status)?.count ?? 0,
    ]),
  ) as CampaignDto["counts"];
  const left = counts.PENDING + counts.SENDING;
  const complete = !left && campaign.buildCursor >= campaign.guestIds.length;
  const status =
    campaign.status === "CANCELLED"
      ? "CANCELLED"
      : !complete
        ? campaign.status
        : counts.FAILED + counts.BOUNCED + counts.SKIPPED + counts.UNKNOWN
          ? "PARTIAL"
          : "COMPLETED";
  return {
    id: String(campaign._id),
    type: campaign.type,
    status,
    expectedDeliveryCount: campaign.guestIds.length,
    counts,
    retryableFailedCount:
      outcomes.find((row) => row._id === "FAILED")?.withPayload ?? 0,
    createdAt: campaign.createdAt.toISOString(),
    updatedAt: campaign.updatedAt.toISOString(),
    completedAt: campaign.completedAt?.toISOString(),
    nextAttemptAt: next?.nextAttemptAt?.toISOString(),
  };
}
async function scopedCampaign(
  weddingId: Types.ObjectId,
  id: string,
  session?: ClientSession,
) {
  const { campaigns } = await guestMailStore();
  if (!/^[a-f\d]{24}$/i.test(id)) throw guestMissing();
  const row = await campaigns.findOne(
    { weddingId, _id: planningId(id) },
    { session },
  );
  if (!row) throw guestMissing();
  return row;
}
export async function getCampaign(userId: string, id: string) {
  const { wedding } = await requireWeddingAccess(userId);
  return campaignDto(await scopedCampaign(wedding._id, id));
}
export async function listCampaigns(
  userId: string,
  query: {
    page: number;
    limit: number;
    type?: CampaignType;
    status?: CampaignState;
  },
) {
  const { wedding } = await requireWeddingAccess(userId);
  const { campaigns } = await guestMailStore();
  const { page, limit, type, status } = query;
  const rows = await campaigns
    .find({ weddingId: wedding._id, ...(type ? { type } : {}) })
    .sort({ createdAt: -1, _id: -1 })
    .toArray();
  const data: CampaignDto[] = [];
  if (!status) {
    data.push(
      ...(await Promise.all(
        rows.slice((page - 1) * limit, page * limit).map(campaignDto),
      )),
    );
    return {
      data,
      meta: {
        page,
        limit,
        total: rows.length,
        totalPages: Math.ceil(rows.length / limit),
      },
    };
  }
  let total = 0;
  for (const row of rows) {
    const dto = await campaignDto(row);
    if (dto.status === status) {
      total++;
      if (total > (page - 1) * limit && total <= page * limit) data.push(dto);
    }
  }
  return {
    data,
    meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
  };
}
export async function listGuestMail(
  userId: string,
  scope: { campaignId?: string; guestId?: string },
  query: { page: number; limit: number; status?: DeliveryState },
) {
  const { wedding } = await requireWeddingAccess(userId);
  const { deliveries } = await guestMailStore();
  const campaign = scope.campaignId
    ? await scopedCampaign(wedding._id, scope.campaignId)
    : null;
  const guest = scope.guestId
    ? await findGuest(wedding._id, scope.guestId)
    : null;
  const { page, limit, status } = query;
  const filter = {
    weddingId: wedding._id,
    ...(campaign ? { campaignId: campaign._id } : {}),
    ...(guest ? { guestId: guest._id } : {}),
    ...(status ? { status } : {}),
  };
  const [rows, total] = await Promise.all([
    deliveries
      .find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .toArray(),
    deliveries.countDocuments(filter),
  ]);
  return {
    data: rows.map((row) => ({
      id: String(row._id),
      guestId: String(row.guestId),
      recipientEmail: row.recipientEmail,
      purpose: row.purpose,
      status: row.status,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
      acceptedAt: row.acceptedAt?.toISOString(),
      deliveredAt: row.deliveredAt?.toISOString(),
      bouncedAt: row.bouncedAt?.toISOString(),
      failureCode: row.failureCode,
    })),
    meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
  };
}
export async function createCampaign(
  identity: SessionIdentity,
  input: CampaignInput,
  requestKey: string,
) {
  requireGuestEmail();
  const fingerprint = createHash("sha256")
    .update(
      JSON.stringify([
        input.type,
        input.selection.mode,
        input.selection.mode === "SELECTED"
          ? [...new Set(input.selection.guestIds)].sort()
          : null,
        ...(input.confirmation
          ? [
              [
                input.confirmation.recipientEmail,
                input.confirmation.invitationGeneration,
                input.confirmation.resendDeliveryId ?? null,
              ],
            ]
          : []),
        ...(input.reviewedGuestIds
          ? [[...new Set(input.reviewedGuestIds)].sort()]
          : []),
        ...(input.reviewedRecipientHash ? [input.reviewedRecipientHash] : []),
      ]),
    )
    .digest("hex");
  const row = await organizerMutation(
    identity,
    false,
    async ({ wedding }, session) => {
      const { campaigns } = await guestMailStore();
      const existing = await campaigns.findOne(
        { weddingId: wedding._id, requestKey },
        { session },
      );
      if (existing) {
        if (existing.fingerprint !== fingerprint)
          throw planningConflict(
            "IDEMPOTENCY_CONFLICT",
            "Use a new request key for a different campaign.",
          );
        return existing;
      }
      let rows = await selection(wedding, input, session);
      if (
        !wedding.settings?.bulkEmailEnabled &&
        (rows.length > 1 || input.selection.mode === "ALL_ELIGIBLE")
      )
        throw planningConflict(
          "BULK_EMAIL_DISABLED",
          "Bulk email requires platform approval. Select one guest group.",
        );
      const confirmation = input.confirmation;
      if (input.reviewedGuestIds) {
        const reviewed = new Set(input.reviewedGuestIds);
        rows = rows.filter((row) => reviewed.has(String(row._id)));
      }
      if (
        input.reviewedRecipientHash &&
        recipientHash(rows) !== input.reviewedRecipientHash
      )
        throw planningConflict(
          "RECIPIENT_CHANGED",
          "A reviewed email address or invitation link changed. Preview the recipients again.",
        );
      const row = rows[0];
      if (
        confirmation &&
        (row?.email !== confirmation.recipientEmail ||
          row.invitationGeneration !== confirmation.invitationGeneration)
      )
        throw planningConflict(
          "RECIPIENT_CHANGED",
          "The email address or invitation link changed. Review the guest before sending.",
        );
      if (input.type === "GUEST_INVITATION") {
        const eligible = await guestEmailEligibility(
          wedding,
          rows,
          input.type,
          session,
        );
        const { building, latest } = await campaignSendStatus(
          wedding,
          rows,
          input.type,
          session,
        );
        if (confirmation?.resendDeliveryId) {
          const id = String(row._id);
          const delivery = latest.get(id);
          if (
            eligible.get(id) ||
            building.has(id) ||
            delivery?.id !== confirmation.resendDeliveryId ||
            !resendable(delivery.status)
          )
            throw planningConflict(
              "INVITATION_EMAIL_CHANGED",
              "The invitation or its delivery status changed. Review email status before resending.",
            );
        } else {
          rows = rows.filter((row) => {
            const id = String(row._id);
            return (
              !eligible.get(id) &&
              !sendBlock(building.has(id), latest.get(id)?.status)
            );
          });
        }
        if (!rows.length)
          throw planningConflict(
            "NO_INVITATION_RECIPIENTS",
            "No invitation emails can be queued. Review recipient eligibility and email status.",
          );
      } else {
        const eligible = await guestEmailEligibility(
          wedding,
          rows,
          input.type,
          session,
        );
        const { building, latest } = await campaignSendStatus(
          wedding,
          rows,
          input.type,
          session,
        );
        rows = rows.filter((row) => {
          const id = String(row._id);
          return (
            !eligible.get(id) &&
            !reminderBlock(building.has(id), latest.get(id))
          );
        });
        if (!rows.length)
          throw planningConflict(
            "NO_REMINDER_RECIPIENTS",
            "No reminders can be queued. Review the current recipients and email status.",
          );
      }
      if (
        !wedding.settings?.bulkEmailEnabled &&
        (await campaigns.countDocuments(
          {
            weddingId: wedding._id,
            createdAt: { $gte: new Date(Date.now() - 86400000) },
          },
          { session },
        )) >= 10
      )
        throw planningConflict(
          "EMAIL_LIMIT",
          "This wedding has reached its single-recipient limit for today.",
        );
      const now = new Date();
      const created: Campaign = {
        _id: new Types.ObjectId(),
        weddingId: wedding._id,
        requestKey,
        fingerprint,
        type: input.type,
        status: "BUILDING",
        createdByUserId: planningId(identity.userId),
        guestIds: rows.map((row) => row._id),
        ...(confirmation && {
          recipientConfirmation: {
            recipientEmail: confirmation.recipientEmail,
            invitationGeneration: confirmation.invitationGeneration,
          },
        }),
        ...(input.reviewedRecipientHash && {
          reviewedRecipients: Object.fromEntries(
            rows.map((row) => [
              String(row._id),
              {
                recipientEmail: row.email!,
                invitationGeneration: row.invitationGeneration,
              },
            ]),
          ),
        }),
        buildCursor: 0,
        createdAt: now,
        updatedAt: now,
      };
      await campaigns.insertOne(created, { session });
      return created;
    },
  );
  return { id: row._id, weddingId: row.weddingId, dto: await campaignDto(row) };
}

export async function buildCampaign(
  id?: Types.ObjectId,
  weddingId?: Types.ObjectId,
) {
  const { campaigns, connection, jobs, deliveries } = await guestMailStore();
  const { guests } = await guestStore();
  const { weddings } = await weddingStore();
  const config = requireGuestEmail();
  return connection.transaction(async (session) => {
    const campaign = await campaigns.findOne(
      {
        status: "BUILDING",
        ...(id ? { _id: id } : {}),
        ...(weddingId ? { weddingId } : {}),
      },
      { session, sort: { updatedAt: 1 } },
    );
    if (!campaign) return null;
    const now = new Date();
    const wedding = await weddings
      .findOne({ _id: campaign.weddingId, lifecycle: "ACTIVE" })
      .session(session)
      .lean();
    if (!wedding) {
      await campaigns.updateOne(
        { _id: campaign._id },
        { $set: { status: "CANCELLED", updatedAt: now, completedAt: now } },
        { session },
      );
      return null;
    }
    const batch = campaign.guestIds.slice(
      campaign.buildCursor,
      campaign.buildCursor + 12,
    );
    const rows = await guests
      .find({ weddingId: wedding._id, _id: { $in: batch } }, { session })
      .toArray();
    const byId = new Map(rows.map((row) => [String(row._id), row]));
    const eligibility = await guestEmailEligibility(
      wedding,
      rows,
      campaign.type,
      session,
    );
    for (const guestId of batch) {
      const guest = byId.get(String(guestId));
      const confirmation =
        campaign.recipientConfirmation ??
        campaign.reviewedRecipients?.[String(guestId)];
      const reason = !guest
        ? "GUEST_REMOVED"
        : confirmation &&
            (guest.email !== confirmation.recipientEmail ||
              guest.invitationGeneration !== confirmation.invitationGeneration)
          ? "RECIPIENT_CHANGED"
          : eligibility.get(String(guestId));
      const deliveryId = new Types.ObjectId();
      const dedupeKey = String(campaign._id) + "/" + guestId;
      const delivery: CampaignDelivery = {
        _id: deliveryId,
        weddingId: wedding._id,
        scope: "WEDDING",
        campaignId: campaign._id,
        guestId,
        purpose: campaign.type,
        recipientEmail: guest?.email ?? "",
        dedupeKey,
        credentialGeneration: guest?.invitationGeneration ?? 0,
        payloadKeyVersion: "1",
        status: reason ? "SKIPPED" : "PENDING",
        createdAt: now,
        updatedAt: now,
        ...(reason ? { failureCode: reason } : {}),
      };
      if (guest && !reason) {
        const link = await invitationLink(wedding, guest, session);
        const invitation = await previewInvitation(
          wedding,
          String(guestId),
          session,
        );
        delivery.invitationFingerprint = invitationFingerprint(invitation);
        const message = await guestEmail(
          config.from,
          campaign.type,
          invitation,
          link.url,
        );
        delivery.encryptedPayload = encryptRecoveryToken(
          JSON.stringify(message),
          config.key,
          String(deliveryId),
        );
        const job: CampaignJob = {
          _id: new Types.ObjectId(),
          weddingId: wedding._id,
          campaignId: campaign._id,
          scope: "WEDDING",
          type: "EMAIL_BATCH",
          purpose: "GUEST_CAMPAIGN",
          payload: { deliveryIds: [deliveryId] },
          dedupeKey,
          providerIdempotencyKey: "guest-email/" + deliveryId + "/0",
          status: "PENDING",
          attemptCount: 0,
          leaseGeneration: 0,
          nextAttemptAt: now,
          createdAt: now,
          dispatchState: "NOT_STARTED",
        };
        await jobs.insertOne(job, { session });
      }
      await deliveries.insertOne(delivery, { session });
    }
    const cursor = campaign.buildCursor + batch.length;
    await campaigns.updateOne(
      { _id: campaign._id, weddingId: wedding._id, status: "BUILDING" },
      {
        $set: {
          buildCursor: cursor,
          updatedAt: now,
          status: cursor === campaign.guestIds.length ? "READY" : "BUILDING",
        },
      },
      { session },
    );
    return campaign._id;
  });
}
export async function cancelCampaign(identity: SessionIdentity, id: string) {
  const row = await organizerMutation(
    identity,
    false,
    async ({ wedding }, session) => {
      const { campaigns, deliveries, jobs } = await guestMailStore();
      const campaign = await scopedCampaign(wedding._id, id, session);
      const target = { weddingId: wedding._id, campaignId: campaign._id };
      const now = new Date();
      const ambiguous = {
        ...target,
        dispatchState: "ATTEMPTED" as const,
      };
      const uncertainDeliveries = (
        await jobs
          .find(
            { ...ambiguous, status: { $in: ["PENDING", "PROCESSING"] } },
            {
              session,
              projection: { payload: 1 },
            },
          )
          .toArray()
      ).flatMap((job) => job.payload.deliveryIds);
      await jobs.updateMany(
        { ...ambiguous, status: "PENDING" },
        {
          $set: {
            status: "NEEDS_REVIEW",
            dispatchState: "UNKNOWN",
            finishedAt: now,
          },
        },
        { session },
      );
      await deliveries.updateMany(
        { ...target, status: "PENDING", _id: { $in: uncertainDeliveries } },
        {
          $set: {
            status: "UNKNOWN",
            updatedAt: now,
            failureCode: "PROVIDER_UNCONFIRMED",
          },
          $unset: { encryptedPayload: "" },
        },
        { session },
      );
      await deliveries.updateMany(
        { ...target, status: "PENDING" },
        {
          $set: {
            status: "SKIPPED",
            failureCode: "CAMPAIGN_CANCELLED",
            updatedAt: now,
          },
          $unset: { encryptedPayload: "" },
        },
        { session },
      );
      await jobs.updateMany(
        { ...target, status: "PENDING" },
        { $set: { status: "CANCELLED", finishedAt: now } },
        { session },
      );
      await campaigns.updateOne(
        { _id: campaign._id, weddingId: wedding._id },
        { $set: { status: "CANCELLED", updatedAt: now, completedAt: now } },
        { session },
      );
      return {
        ...campaign,
        status: "CANCELLED" as const,
        updatedAt: now,
        completedAt: now,
      };
    },
  );
  return campaignDto(row);
}
export async function retryCampaign(
  identity: SessionIdentity,
  id: string,
  deliveryIds?: string[],
) {
  return organizerMutation(identity, false, async ({ wedding }, session) => {
    const campaign = await scopedCampaign(wedding._id, id, session);
    if (campaign.status === "BUILDING")
      throw planningConflict(
        "CAMPAIGN_UNAVAILABLE",
        "This campaign cannot be retried.",
      );
    const { campaigns, deliveries, jobs } = await guestMailStore();
    const scoped = { weddingId: wedding._id, campaignId: campaign._id };
    if (
      campaign.status === "CANCELLED" &&
      (await jobs.findOne(
        {
          ...scoped,
          status: { $in: ["PENDING", "PROCESSING"] },
        },
        { session, projection: { _id: 1 } },
      ))
    ) {
      throw planningConflict(
        "CAMPAIGN_UNAVAILABLE",
        "Wait for the remaining delivery to finish before retrying.",
      );
    }
    const rows = await deliveries
      .find(
        {
          ...scoped,
          ...(deliveryIds
            ? { _id: { $in: deliveryIds.map(planningId) } }
            : { status: "FAILED", encryptedPayload: { $exists: true } }),
        },
        { session },
      )
      .limit(100)
      .toArray();
    if (deliveryIds && rows.length !== new Set(deliveryIds).size)
      throw guestMissing();
    const now = new Date();
    const config = requireGuestEmail();
    const failed = rows.filter(
      (row) => row.status === "FAILED" && row.encryptedPayload,
    );
    if (failed.length && campaign.status === "CANCELLED") {
      await campaigns.updateOne(
        { weddingId: wedding._id, _id: campaign._id, status: "CANCELLED" },
        {
          $set: {
            status: "READY",
            buildCursor: campaign.guestIds.length,
            updatedAt: now,
          },
          $unset: { completedAt: "" },
        },
        { session },
      );
    }
    for (const row of failed) {
      const encryptedPayload = encryptRecoveryToken(
        JSON.stringify({
          ...JSON.parse(
            decryptRecoveryToken(
              row.encryptedPayload!,
              config.key,
              String(row._id),
            ),
          ),
          from: config.from,
        }),
        config.key,
        String(row._id),
      );
      await deliveries.updateOne(
        { ...scoped, _id: row._id },
        {
          $set: { status: "PENDING", updatedAt: now, encryptedPayload },
          $unset: { failureCode: "", purgeAt: "" },
        },
        { session },
      );
      await jobs.updateOne(
        { ...scoped, "payload.deliveryIds": row._id, status: "FAILED" },
        {
          $set: {
            status: "PENDING",
            nextAttemptAt: now,
            attemptCount: 0,
            dispatchState: "NOT_STARTED",
            providerIdempotencyKey:
              "guest-email/" + row._id + "/" + new Types.ObjectId(),
          },
          $unset: {
            firstDispatchAt: "",
            quotaReservedAt: "",
            finishedAt: "",
            purgeAt: "",
          },
        },
        { session },
      );
    }
    return { id: campaign._id, weddingId: wedding._id };
  });
}
