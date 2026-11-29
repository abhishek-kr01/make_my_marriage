import "server-only";
import { randomUUID } from "node:crypto";
import { Types, type ClientSession } from "mongoose";
import { AuthError, authUnavailable } from "@/server/auth/auth-errors";
import type { SessionIdentity } from "@/server/auth/auth-tokens";
import {
  revokeAccountCredentials,
  verifyCurrentPassword,
} from "@/server/modules/auth/account-settings";
import { guardAccountMutation } from "@/server/modules/auth/auth-service";
import { authStore } from "@/server/modules/auth/auth-store";
import { deletionTime } from "@/server/modules/media/media-service";
import { mediaStore } from "@/server/modules/media/media-store";
import {
  hasAnotherAdmin,
  organizerMutation,
} from "@/server/modules/organizers/organizer-members";
import { weddingStore } from "@/server/modules/weddings/wedding-store";

type DeletionJob = {
  _id: string;
  target: Types.ObjectId;
  kind: "ACCOUNT" | "WEDDING";
  phase: number;
  nextAt: Date;
  lease?: string;
  leaseUntil?: Date;
};
const batchSize = 40;
const tenantCollections = [
  "email_deliveries",
  "email_campaigns",
  "jobs",
  "guest_invitations",
  "organizer_invitations",
  "gallery_access_links",
  "abuse_reports",
  "wedding_websites",
  "livestreams",
  "expenses",
  "tasks",
  "vendors",
  "events",
  "albums",
  "guests",
  "wedding_memberships",
];
const accountCollections = ["password_reset_tokens", "sessions"];

async function lifecycleStore() {
  const { connection } = await weddingStore();
  const db = connection.db;
  if (!db) throw authUnavailable();
  return { connection, db, jobs: db.collection<DeletionJob>("lifecycle_jobs") };
}

async function queue(
  kind: DeletionJob["kind"],
  target: Types.ObjectId,
  session: ClientSession,
) {
  const { jobs } = await lifecycleStore();
  const _id = kind + ":" + target;
  await jobs.updateOne(
    { _id },
    { $setOnInsert: { target, kind, phase: 0, nextAt: new Date() } },
    { upsert: true, session },
  );
}

export async function requestWeddingDeletion(
  identity: SessionIdentity,
  password: string,
) {
  await verifyCurrentPassword(identity, password);
  return organizerMutation(identity, true, async ({ wedding }, session) => {
    const { weddings } = await weddingStore();
    await weddings.updateOne(
      { _id: wedding._id },
      {
        $set: {
          lifecycle: "DELETING",
          "settings.galleryEnabled": false,
          "settings.bulkEmailEnabled": false,
        },
        $inc: { accessVersion: 1, credentialVersion: 1 },
      },
      { session },
    );
    await queue("WEDDING", wedding._id, session);
  });
}

export async function requestAccountDeletion(
  identity: SessionIdentity,
  password: string,
) {
  await verifyCurrentPassword(identity, password);
  const { connection, users } = await authStore();
  const { memberships, weddings } = await weddingStore();
  const id = new Types.ObjectId(identity.userId);
  await connection.transaction(async (session) => {
    await guardAccountMutation(identity, session);
    const user = await users.findById(id).session(session).lean();
    if (user?.platformRole === "OPERATOR")
      throw new AuthError(
        409,
        "OPERATOR_ACCOUNT",
        "Contact platform support to close an operator account.",
      );
    const member = await memberships
      .findOne({ userId: id, status: "ACTIVE" })
      .session(session)
      .lean();
    if (member) {
      if (member.accessHeldAt)
        throw new AuthError(
          409,
          "MEMBERSHIP_RESTRICTED",
          "This membership requires support review before it can be changed.",
        );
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
        member.role === "ADMIN" &&
        !(await hasAnotherAdmin(member.weddingId, member._id, session))
      )
        throw new AuthError(
          409,
          "LAST_ADMIN",
          "Promote another organizer to Admin before deleting this account.",
        );
      await memberships.updateOne(
        { _id: member._id },
        {
          $set: { status: "LEFT", endedAt: new Date() },
        },
        { session },
      );
      const { db } = await lifecycleStore();
      await db.collection("tasks").updateMany(
        {
          weddingId: member.weddingId,
          assignedMembershipId: member._id,
          status: { $in: ["PENDING", "IN_PROGRESS"] },
        },
        {
          $unset: { assignedMembershipId: "" },
          $inc: { revision: 1 },
          $currentDate: { updatedAt: true },
        },
        { session },
      );
    }
    await users.updateOne(
      { _id: id },
      {
        $set: { status: "DELETING" },
        $unset: { profileAssetId: "" },
        $inc: { authVersion: 1 },
      },
      { session },
    );
    await revokeAccountCredentials(id, "ACCOUNT_DELETION", session);
    await queue("ACCOUNT", id, session);
  });
}

async function retireAssets(job: DeletionJob) {
  const { assets } = await mediaStore();
  const scope =
    job.kind === "WEDDING"
      ? { weddingId: job.target }
      : { ownerUserId: job.target, ownerType: "USER" as const };
  const pending = await assets
    .find({ ...scope, status: { $ne: "DELETING" } })
    .limit(batchSize)
    .toArray();
  for (const asset of pending)
    await assets.updateOne(
      { _id: asset._id, revision: asset.revision },
      {
        $set: {
          status: "DELETING",
          cleanupAfter: deletionTime(asset),
          deleteRequestedAt: new Date(),
        },
        $inc: { revision: 1 },
      },
    );
  return !(await assets.findOne(scope, { projection: { _id: 1 } }));
}

export async function processLifecycleDeletion() {
  const { connection, db, jobs } = await lifecycleStore();
  const now = new Date();
  const lease = randomUUID();
  const job = await jobs.findOneAndUpdate(
    {
      nextAt: { $lte: now },
      $or: [{ leaseUntil: { $exists: false } }, { leaseUntil: { $lte: now } }],
    },
    { $set: { lease, leaseUntil: new Date(now.getTime() + 60_000) } },
    {
      sort: { nextAt: 1 },
      returnDocument: "after",
    },
  );
  if (!job) return;
  const fence = { _id: job._id, lease };
  let next = job.phase;
  try {
    if (job.phase === 0) {
      const assetsGone = await retireAssets(job);
      const settlingEmail =
        job.kind === "WEDDING" &&
        (await db.collection("jobs").findOne(
          {
            weddingId: job.target,
            status: "PROCESSING",
            leaseUntil: { $gt: new Date(Date.now() - 15_000) },
          },
          { projection: { _id: 1 } },
        ));
      if (assetsGone && !settlingEmail) next++;
    } else {
      const collection = (
        job.kind === "WEDDING" ? tenantCollections : accountCollections
      )[job.phase - 1];
      if (collection) {
        const scope =
          job.kind === "WEDDING"
            ? { weddingId: job.target }
            : { userId: job.target };
        const rows = db.collection(collection);
        const ids = await rows
          .find(scope, { projection: { _id: 1 } })
          .limit(batchSize)
          .toArray();
        if (ids.length)
          await rows.deleteMany({
            ...scope,
            _id: { $in: ids.map(({ _id }) => _id) },
          });
        if (ids.length < batchSize) next++;
      } else {
        await connection.transaction(async (session) => {
          if (!(await jobs.deleteOne(fence, { session })).deletedCount) return;
          if (job.kind === "ACCOUNT") {
            const { users } = await authStore();
            const user = await users
              .findOne({ _id: job.target, status: "DELETING" })
              .session(session)
              .lean();
            if (user) {
              await db
                .collection("password_reset_deliveries")
                .deleteMany({ recipient: user.normalizedEmail }, { session });
              await users.deleteOne(
                { _id: job.target, status: "DELETING" },
                { session },
              );
            }
          } else {
            const { weddings } = await weddingStore();
            await weddings.deleteOne(
              { _id: job.target, lifecycle: "DELETING" },
              { session },
            );
          }
        });
        return;
      }
    }
  } finally {
    await jobs.updateOne(fence, {
      $set: {
        phase: next,
        nextAt: new Date(Date.now() + (next === job.phase ? 15_000 : 0)),
      },
      $unset: { lease: "", leaseUntil: "" },
    });
  }
}
