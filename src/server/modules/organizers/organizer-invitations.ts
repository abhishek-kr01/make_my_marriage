import "server-only";
import { randomBytes } from "node:crypto";
import { Types, type ClientSession } from "mongoose";
import { authConfig } from "@/config/auth-config";
import { requireOrganizerEmailConfig } from "@/config/organizer-email-config";
import { AuthError } from "@/server/auth/auth-errors";
import { tokenDigest, type SessionIdentity } from "@/server/auth/auth-tokens";
import { encryptRecoveryToken } from "@/server/auth/recovery-secret";
import { organizerEmail } from "@/server/integrations/resend/organizer-email";
import { authStore } from "@/server/modules/auth/auth-store";
import { consume } from "@/server/modules/auth/auth-rate-limit";
import { requireWeddingAccess } from "@/server/modules/weddings/wedding-access";
import {
  weddingStore,
  withinWeddingRetention,
  type WeddingRecord,
} from "@/server/modules/weddings/wedding-store";
import {
  invitationToken,
  type InvitationStatus,
  type OrganizerInvitationDTO,
  type OrganizerRole,
} from "@/shared/contracts/organizers";
import {
  organizerId,
  organizerMutation,
  organizerNotFound,
  pageOf,
  requireAdmin,
} from "./organizer-members";
import {
  organizerStore,
  type Invitation,
  type OrganizerEmailPayload,
} from "./organizer-store";

export const day = 86_400_000;
export const invitationRetentionMs = 90 * day;

export function invitationUnavailable() {
  return new AuthError(
    404,
    "INVITATION_UNAVAILABLE",
    "This invitation is no longer available. Ask your wedding Admin for a new link.",
  );
}

export function activeMembershipConflict() {
  return new AuthError(
    409,
    "ACTIVE_WEDDING_EXISTS",
    "This account already has an active wedding membership. Contact support if you need help with access.",
  );
}

async function uncertainRecipients(
  weddingId: Types.ObjectId,
  emails: string[],
  session?: ClientSession,
) {
  const { deliveries, jobs } = await organizerStore();
  const candidates = await deliveries
    .find(
      {
        weddingId,
        purpose: "ORGANIZER_INVITATION",
        recipientEmail: { $in: emails },
        status: { $in: ["PENDING", "SENDING", "UNKNOWN"] },
      },
      { session, projection: { recipientEmail: 1, status: 1, batchJobId: 1 } },
    )
    .toArray();
  const pending = candidates.filter((row) => row.status === "PENDING");
  const attempted = pending.length
    ? await jobs
        .find(
          {
            _id: { $in: pending.map((row) => row.batchJobId) },
            weddingId,
            purpose: "ORGANIZER_INVITATION",
            dispatchState: "ATTEMPTED",
          },
          { session, projection: { _id: 1 } },
        )
        .toArray()
    : [];
  const ids = new Set(attempted.map(({ _id }) => String(_id)));
  return new Set(
    candidates
      .filter(
        (row) => row.status !== "PENDING" || ids.has(String(row.batchJobId)),
      )
      .map((row) => row.recipientEmail),
  );
}

async function invitationDtos(
  rows: Invitation[],
  now: Date,
  session?: ClientSession,
): Promise<OrganizerInvitationDTO[]> {
  if (!rows.length) return [];
  const { deliveries } = await organizerStore();
  const states = await deliveries
    .find(
      {
        _id: { $in: rows.map((row) => row.deliveryId) },
        purpose: "ORGANIZER_INVITATION",
      },
      { session, projection: { _id: 1, status: 1, failureCode: 1 } },
    )
    .toArray();
  const byId = new Map(states.map((row) => [row._id.toString(), row]));
  const uncertain = await uncertainRecipients(
    rows[0].weddingId,
    rows.map((row) => row.recipientEmail),
    session,
  );
  return rows.map((row) => ({
    id: row._id.toString(),
    recipientEmail: row.recipientEmail,
    role: row.role,
    status:
      row.status === "PENDING" && row.expiresAt <= now ? "EXPIRED" : row.status,
    expiresAt: row.expiresAt.toISOString(),
    acceptedAt: row.acceptedAt?.toISOString(),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    emailStatus: byId.get(row.deliveryId.toString())?.status,
    emailFailureCode: byId.get(row.deliveryId.toString())?.failureCode,
    emailNeedsReview: uncertain.has(row.recipientEmail),
  }));
}

export async function listInvitations(
  userId: string,
  {
    status,
    page,
    limit,
  }: { status?: InvitationStatus; page: number; limit: number },
) {
  const { wedding, membership } = await requireWeddingAccess(userId);
  requireAdmin(membership.role);
  const { invitations } = await organizerStore();
  const now = new Date();
  const filter = {
    weddingId: wedding._id,
    ...(status === "EXPIRED"
      ? {
          $or: [
            { status },
            { status: "PENDING" as const, expiresAt: { $lte: now } },
          ],
        }
      : status === "PENDING"
        ? { status, expiresAt: { $gt: now } }
        : status
          ? { status }
          : {}),
  };
  const [rows, total] = await Promise.all([
    invitations
      .find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .toArray(),
    invitations.countDocuments(filter),
  ]);
  return pageOf(await invitationDtos(rows, now), page, limit, total);
}

export async function checkOrganizerCapacity(
  wedding: WeddingRecord,
  session: ClientSession,
) {
  const { memberships } = await weddingStore();
  if (
    (await memberships
      .countDocuments({ weddingId: wedding._id, status: "ACTIVE" })
      .session(session)) >= (wedding.limits?.maxOrganizers ?? 10)
  ) {
    throw new AuthError(
      409,
      "ORGANIZER_LIMIT",
      "This wedding has reached its organizer limit.",
    );
  }
}

export async function sendInvitation(
  identity: SessionIdentity,
  input: { email: string; role: OrganizerRole } | string,
) {
  await consume("organizer-invite-write", identity.userId, 12);
  return organizerMutation(identity, true, async ({ wedding }, session) => {
    const { sender, key } = requireOrganizerEmailConfig();
    const { origin } = authConfig();
    const { invitations, deliveries, jobs } = await organizerStore();
    const { users } = await authStore();
    const { memberships } = await weddingStore();
    const now = new Date();
    const previous =
      typeof input === "string"
        ? await invitations.findOne(
            {
              _id: organizerId(input),
              weddingId: wedding._id,
              status: { $in: ["PENDING", "EXPIRED"] },
            },
            { session },
          )
        : null;
    if (typeof input === "string" && !previous) throw organizerNotFound();
    const details =
      typeof input === "string"
        ? { email: previous!.recipientEmail, role: previous!.role }
        : input;
    if (
      (await uncertainRecipients(wedding._id, [details.email], session)).has(
        details.email,
      )
    )
      throw new AuthError(
        409,
        "EMAIL_NEEDS_REVIEW",
        "The previous email is processing or needs review. Check delivery status before sending again.",
      );
    const recipient = await users
      .findOne({ normalizedEmail: details.email })
      .select("_id")
      .session(session);
    if (
      recipient &&
      (await memberships
        .exists({
          weddingId: wedding._id,
          userId: recipient._id,
          status: "ACTIVE",
        })
        .session(session))
    ) {
      throw new AuthError(
        409,
        "ALREADY_ORGANIZER",
        "This person is already an organizer.",
      );
    }
    await checkOrganizerCapacity(wedding, session);
    await invitations.updateMany(
      {
        weddingId: wedding._id,
        normalizedRecipientEmail: details.email,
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
      { session },
    );
    const pending = await invitations.findOne(
      {
        weddingId: wedding._id,
        normalizedRecipientEmail: details.email,
        status: "PENDING",
      },
      { session },
    );
    if (pending && !pending._id.equals(previous?._id)) {
      throw new AuthError(
        409,
        "INVITATION_PENDING",
        "An invitation is already pending for this email. You can resend it.",
      );
    }
    if (
      (await invitations.countDocuments(
        { weddingId: wedding._id, status: "PENDING", expiresAt: { $gt: now } },
        { session },
      )) >= 50 &&
      !pending
    ) {
      throw new AuthError(
        409,
        "INVITATION_LIMIT",
        "Resolve existing pending invitations before sending more.",
      );
    }
    const raw = randomBytes(32).toString("base64url");
    const inviterId = new Types.ObjectId(identity.userId);
    const inviter = await users
      .findById(inviterId)
      .select("name")
      .session(session);
    const row: Invitation = {
      _id: previous?._id ?? new Types.ObjectId(),
      weddingId: wedding._id,
      role: details.role,
      recipientEmail: details.email,
      normalizedRecipientEmail: details.email,
      status: "PENDING",
      invitedByUserId: inviterId,
      createdAt: previous?.createdAt ?? now,
      updatedAt: now,
      tokenDigest: tokenDigest(raw),
      credentialVersion: wedding.credentialVersion,
      generation: (previous?.generation ?? 0) + 1,
      deliveryId: new Types.ObjectId(),
      expiresAt: new Date(now.getTime() + 7 * day),
    };
    if (previous)
      await invitations.replaceOne(
        { _id: row._id, weddingId: wedding._id },
        row,
        { session },
      );
    else await invitations.insertOne(row, { session });
    const link = new URL("/organizer-invite", origin);
    link.hash = new URLSearchParams({ token: raw }).toString();
    const payload: OrganizerEmailPayload = await organizerEmail({
      from: sender,
      title: wedding.title,
      inviter: inviter?.name ?? "A wedding Admin",
      role: row.role,
      link: link.toString(),
      expiresAt: row.expiresAt.toISOString(),
    });
    const dedupeKey = "organizer-invitation/" + row.deliveryId.toString();
    const jobId = new Types.ObjectId();
    await deliveries.insertOne(
      {
        _id: row.deliveryId,
        scope: "WEDDING",
        purpose: "ORGANIZER_INVITATION",
        weddingId: wedding._id,
        organizerInvitationId: row._id,
        batchJobId: jobId,
        recipientEmail: row.recipientEmail,
        dedupeKey,
        credentialGeneration: row.generation,
        encryptedPayload: encryptRecoveryToken(
          JSON.stringify(payload),
          key,
          row.deliveryId.toString(),
        ),
        payloadKeyVersion: "1",
        status: "PENDING",
        createdAt: now,
      },
      { session },
    );
    await jobs.insertOne(
      {
        _id: jobId,
        scope: "WEDDING",
        type: "EMAIL_BATCH",
        purpose: "ORGANIZER_INVITATION",
        weddingId: wedding._id,
        dedupeKey,
        payload: { deliveryIds: [row.deliveryId] },
        status: "PENDING",
        attemptCount: 0,
        maxAttempts: 3,
        nextAttemptAt: now,
        leaseGeneration: 0,
        providerIdempotencyKey: dedupeKey,
        dispatchState: "NOT_STARTED",
        createdAt: now,
      },
      { session },
    );
    const [data] = await invitationDtos([row], now, session);
    return { data, jobId };
  });
}

export function cancelInvitation(identity: SessionIdentity, id: string) {
  return organizerMutation(identity, true, async ({ wedding }, session) => {
    const { invitations } = await organizerStore();
    const now = new Date();
    const invitation = await invitations.findOneAndUpdate(
      {
        _id: organizerId(id),
        weddingId: wedding._id,
        status: "PENDING",
        expiresAt: { $gt: now },
      },
      {
        $set: {
          status: "CANCELLED",
          cancelledAt: now,
          updatedAt: now,
          purgeAt: new Date(now.getTime() + invitationRetentionMs),
        },
      },
      { session, returnDocument: "after" },
    );
    if (!invitation) throw organizerNotFound();
    const [data] = await invitationDtos([invitation], now, session);
    return data;
  });
}

export async function findInvitation(digest: string, session?: ClientSession) {
  const { invitations } = await organizerStore();
  const { weddings } = await weddingStore();
  const invitation = await invitations.findOne(
    { tokenDigest: digest, status: "PENDING", expiresAt: { $gt: new Date() } },
    { session },
  );
  if (!invitation) throw invitationUnavailable();
  const wedding = await weddings
    .findOne({
      _id: invitation.weddingId,
      lifecycle: "ACTIVE",
      credentialVersion: invitation.credentialVersion,
    })
    .session(session ?? null)
    .lean();
  if (!wedding || !withinWeddingRetention(wedding))
    throw invitationUnavailable();
  return { invitation, wedding };
}

export async function previewInvitation(raw: string) {
  const token = invitationToken.safeParse(raw);
  if (!token.success) throw invitationUnavailable();
  const digest = tokenDigest(token.data);
  await consume("organizer-preview", "global", 180);
  await consume("organizer-preview", digest, 20);
  const { invitation, wedding } = await findInvitation(digest);
  return {
    weddingTitle: wedding.title,
    recipientEmail: invitation.recipientEmail,
    role: invitation.role,
    expiresAt: invitation.expiresAt.toISOString(),
  };
}
