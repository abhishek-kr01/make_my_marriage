import "server-only";
import { Types, type ClientSession } from "mongoose";
import type { z } from "zod";
import { AuthError, authUnavailable } from "@/server/auth/auth-errors";
import type { SessionIdentity } from "@/server/auth/auth-tokens";
import { counterKey } from "@/server/modules/auth/auth-rate-limit";
import {
  revokeAccountCredentials,
  verifyCurrentPassword,
} from "@/server/modules/auth/account-settings";
import { guardAccountMutation } from "@/server/modules/auth/auth-service";
import { authStore, type AuthUser } from "@/server/modules/auth/auth-store";
import { mediaStore, type AbuseRow } from "@/server/modules/media/media-store";
import {
  hasAnotherAdmin,
  pageOf,
} from "@/server/modules/organizers/organizer-members";
import {
  weddingStore,
  withinWeddingRetention,
  type WeddingRecord,
} from "@/server/modules/weddings/wedding-store";
import {
  platformLimitCaps,
  type accountFilters,
  type abuseFilters,
  type weddingFilters,
  type platformLimitsInput,
  type PlatformAccount,
  type PlatformAbuseReport,
  type PlatformWedding,
} from "@/shared/contracts/platform";

function notFound() {
  return new AuthError(404, "NOT_FOUND", "This record is unavailable.");
}
function conflict(code: string, message: string) {
  return new AuthError(409, code, message);
}
function id(value: string) {
  if (!/^[a-f\d]{24}$/i.test(value)) throw notFound();
  return new Types.ObjectId(value);
}
const accountDto = (user: AuthUser): PlatformAccount => ({
  id: String(user._id),
  email: user.email,
  status: user.status,
  createdAt: user.createdAt.toISOString(),
});
const weddingDto = (wedding: WeddingRecord): PlatformWedding => ({
  id: String(wedding._id),
  status: wedding.status,
  lifecycle: wedding.lifecycle,
  createdAt: wedding.createdAt.toISOString(),
  retentionUntil: wedding.retentionUntil?.toISOString(),
  bulkEmailEnabled: wedding.settings?.bulkEmailEnabled ?? false,
  limits: { ...platformLimitCaps, ...wedding.limits },
  usage: {
    reservedMediaBytes: 0,
    storedMediaBytes: 0,
    reservedPhotoCount: 0,
    storedPhotoCount: 0,
    ...wedding.usage,
  },
});
function reportDto(
  report: AbuseRow & { _id: Types.ObjectId },
): PlatformAbuseReport {
  return {
    id: String(report._id),
    weddingId: report.weddingId?.toString(),
    assetId: report.assetId?.toString(),
    category: report.category,
    description: report.description,
    contactEmail: report.contactEmail,
    status: report.status,
    resolutionCode: report.resolutionCode,
    createdAt: report.createdAt.toISOString(),
  };
}

async function mutation<T>(
  identity: SessionIdentity,
  run: (session: ClientSession) => Promise<T>,
) {
  const { connection, users } = await authStore();
  return connection.transaction(async (session) => {
    await guardAccountMutation(identity, session);
    if (
      !(await users
        .exists({ _id: identity.userId, platformRole: "OPERATOR" })
        .session(session))
    )
      throw new AuthError(
        403,
        "OPERATOR_REQUIRED",
        "Operator authorization is required.",
      );
    return run(session);
  });
}

export async function platformAccounts({
  status,
  page,
  limit,
}: z.output<typeof accountFilters>) {
  const { users } = await authStore();
  const filter = status ? { status } : {};
  const [rows, count] = await Promise.all([
    users
      .find(filter)
      .select("email status createdAt")
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    users.countDocuments(filter),
  ]);
  return pageOf(rows.map(accountDto), page, limit, count);
}
export async function platformWeddings({
  status,
  lifecycle,
  page,
  limit,
}: z.output<typeof weddingFilters>) {
  const { weddings } = await weddingStore();
  const filter = { ...(status && { status }), ...(lifecycle && { lifecycle }) };
  const [rows, count] = await Promise.all([
    weddings
      .find(filter)
      .select(
        "status lifecycle settings.bulkEmailEnabled limits usage createdAt retentionUntil",
      )
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    weddings.countDocuments(filter),
  ]);
  return pageOf(rows.map(weddingDto), page, limit, count);
}
export async function platformReports({
  status,
  category,
  page,
  limit,
}: z.output<typeof abuseFilters>) {
  const { reports } = await mediaStore();
  const filter = { ...(status && { status }), ...(category && { category }) };
  const [rows, count] = await Promise.all([
    reports
      .find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .toArray(),
    reports.countDocuments(filter),
  ]);
  return pageOf(rows.map(reportDto), page, limit, count);
}

export async function setAccountSuspension(
  actor: SessionIdentity,
  input: {
    id: string;
    suspended: boolean;
    currentPassword: string;
    reasonCode?: string;
  },
) {
  const targetId = id(input.id);
  if (String(targetId) === actor.userId)
    throw conflict(
      "SELF_SUSPENSION",
      "Another operator must review this account.",
    );
  await verifyCurrentPassword(actor, input.currentPassword);
  const { users, connection } = await authStore();
  const { memberships, weddings } = await weddingStore();
  const data = await mutation(actor, async (session) => {
    const target = await users.findById(targetId).session(session).lean();
    if (!target || target.status === "DELETING") throw notFound();
    const desired = input.suspended ? "SUSPENDED" : "ACTIVE";
    if (target.status === desired) return accountDto(target);
    if (target.platformRole === "OPERATOR") {
      await connection
        .db!.collection<{ _id: string; version: number }>("platform_locks")
        .updateOne(
          { _id: "operators" },
          { $inc: { version: 1 } },
          { upsert: true, session },
        );
      if (
        input.suspended &&
        !(await users
          .exists({
            _id: { $ne: targetId },
            platformRole: "OPERATOR",
            status: "ACTIVE",
          })
          .session(session))
      )
        throw conflict(
          "LAST_OPERATOR",
          "An active operator must remain available.",
        );
    }
    if (input.suspended) {
      const member = await memberships
        .findOne({ userId: targetId, status: "ACTIVE", role: "ADMIN" })
        .session(session)
        .lean();
      if (member) {
        const wedding = await weddings
          .findByIdAndUpdate(
            member.weddingId,
            {
              $inc: { membershipVersion: 1 },
            },
            { session },
          )
          .lean();
        if (
          wedding &&
          wedding.lifecycle !== "DELETING" &&
          !(await hasAnotherAdmin(member.weddingId, member._id, session))
        )
          throw conflict(
            "LAST_ADMIN",
            "This account is the wedding’s last active Admin. Follow the approved support procedure.",
          );
      }
      await revokeAccountCredentials(targetId, "ACCOUNT_SUSPENDED", session);
    }
    const updated = await users
      .findByIdAndUpdate(
        targetId,
        {
          $set: { status: desired },
          $inc: { authVersion: 1 },
        },
        { session, returnDocument: "after" },
      )
      .lean();
    if (!updated) throw notFound();
    return accountDto(updated);
  });
  console.info("Platform account lifecycle action", {
    actor: actor.userId,
    target: input.id,
    suspended: input.suspended,
    reasonCode: input.reasonCode,
  });
  return data;
}

export async function setWeddingSuspension(
  actor: SessionIdentity,
  input: {
    id: string;
    suspended: boolean;
    currentPassword: string;
    reasonCode?: string;
  },
) {
  const targetId = id(input.id);
  await verifyCurrentPassword(actor, input.currentPassword);
  const { weddings } = await weddingStore();
  const data = await mutation(actor, async (session) => {
    const target = await weddings.findById(targetId).session(session).lean();
    if (!target || target.lifecycle === "DELETING") throw notFound();
    const lifecycle = input.suspended ? "SUSPENDED" : "ACTIVE";
    if (target.lifecycle === lifecycle) return weddingDto(target);
    const updated = await weddings
      .findByIdAndUpdate(
        targetId,
        {
          $set: { lifecycle },
          $inc: {
            accessVersion: 1,
            membershipVersion: 1,
            ...(input.suspended && { credentialVersion: 1 }),
          },
        },
        { session, returnDocument: "after" },
      )
      .lean();
    if (!updated) throw notFound();
    return weddingDto(updated);
  });
  console.info("Platform wedding lifecycle action", {
    actor: actor.userId,
    target: input.id,
    suspended: input.suspended,
    reasonCode: input.reasonCode,
  });
  return data;
}

export async function setWeddingLimits(
  actor: SessionIdentity,
  value: string,
  input: z.output<typeof platformLimitsInput>,
) {
  const targetId = id(value);
  const { weddings } = await weddingStore();
  const { bulkEmailEnabled, retentionUntil, ...limits } = input;
  const summary = await mutation(actor, async (session) => {
    const wedding = await weddings.findById(targetId).session(session).lean();
    if (!wedding || wedding.lifecycle === "DELETING") throw notFound();
    if (
      (limits.storageBytes !== undefined &&
        limits.storageBytes <
          (wedding.usage?.reservedMediaBytes ?? 0) +
            (wedding.usage?.storedMediaBytes ?? 0)) ||
      (limits.maxPhotos !== undefined &&
        limits.maxPhotos <
          (wedding.usage?.reservedPhotoCount ?? 0) +
            (wedding.usage?.storedPhotoCount ?? 0))
    )
      throw conflict(
        "LIMIT_IN_USE",
        "A quota cannot be set below current stored and reserved usage.",
      );
    const updated = await weddings
      .findByIdAndUpdate(
        targetId,
        {
          $set: {
            ...Object.fromEntries(
              Object.entries(limits).map(([field, limit]) => [
                "limits." + field,
                limit,
              ]),
            ),
            ...(bulkEmailEnabled !== undefined && {
              "settings.bulkEmailEnabled": bulkEmailEnabled,
            }),
            ...(retentionUntil && { retentionUntil: new Date(retentionUntil) }),
          },
          ...(retentionUntil === null && { $unset: { retentionUntil: "" } }),
          $inc: {
            accessVersion: 1,
            ...(retentionUntil !== undefined &&
              !withinWeddingRetention(wedding) && { credentialVersion: 1 }),
          },
        },
        { session, returnDocument: "after", runValidators: true },
      )
      .lean();
    if (!updated) throw notFound();
    return weddingDto(updated);
  });
  console.info("Platform wedding limits updated", {
    actor: actor.userId,
    target: value,
    fields: Object.keys(input),
  });
  return summary;
}

export async function resolveReport(
  actor: SessionIdentity,
  value: string,
  input: {
    status: "RESOLVED" | "DISMISSED";
    resolutionCode: string;
  },
) {
  const { reports } = await mediaStore();
  const report = await mutation(actor, async (session) => {
    const updated = await reports.findOneAndUpdate(
      { _id: id(value), status: "OPEN" },
      {
        $set: { ...input, updatedAt: new Date() },
      },
      { session, returnDocument: "after" },
    );
    if (!updated) throw notFound();
    return reportDto(updated);
  });
  console.info("Platform abuse report resolved", {
    actor: actor.userId,
    report: value,
    ...input,
  });
  return report;
}

export async function platformUsage(from?: string, to?: string) {
  const { connection, weddings } = await weddingStore();
  const { rateLimits } = await authStore();
  const db = connection.db;
  if (!db) throw authUnavailable();
  const day = 86_400_000;
  const today = new Date().toISOString().slice(0, 10);
  const start = Date.parse(from ?? today);
  const end = Date.parse(to ?? today) + day;
  if (end <= start || end - start > 31 * day)
    throw new AuthError(
      422,
      "VALIDATION_ERROR",
      "Choose a usage period of up to 31 days.",
    );
  const keys = Array.from({ length: (end - start) / day }, (_, index) =>
    counterKey("places-search", "global", start + index * day),
  );
  const window = { $gte: new Date(start), $lt: new Date(end) };
  const [media, emailAccepted, attempts, jobFailures] = await Promise.all([
    weddings.aggregate<{ bytes: number }>([
      { $group: { _id: null, bytes: { $sum: "$usage.storedMediaBytes" } } },
    ]),
    db.collection("email_deliveries").countDocuments({ acceptedAt: window }),
    rateLimits
      .find({ _id: { $in: keys }, expiresAt: { $gt: new Date() } })
      .lean(),
    db.collection("jobs").countDocuments({
      status: { $in: ["FAILED", "NEEDS_REVIEW"] },
      finishedAt: window,
    }),
  ]);
  return {
    mediaBytes: media[0]?.bytes ?? 0,
    emailAccepted,
    vendorSearches: attempts.reduce(
      (total, counter) => total + counter.count,
      0,
    ),
    jobFailures,
    asOf: new Date().toISOString(),
  };
}
