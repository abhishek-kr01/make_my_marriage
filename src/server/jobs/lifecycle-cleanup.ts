import "server-only";
import { randomUUID } from "node:crypto";
import { mongo, Types, type ClientSession } from "mongoose";
import { AuthError, authUnavailable } from "@/server/auth/auth-errors";
import type { SessionIdentity } from "@/server/auth/auth-tokens";
import {
  revokeAccountCredentials,
  verifyCurrentPassword,
} from "@/server/modules/auth/account-settings";
import { guardAccountMutation } from "@/server/modules/auth/auth-service";
import { authStore } from "@/server/modules/auth/auth-store";
import { deletionTime } from "@/server/modules/media/media-service";
import type { MediaRow } from "@/server/modules/media/media-store";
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
  attempts?: number;
  consecutiveFailures?: number;
  lastError?: { name: string; code?: number; at: Date };
};
type PhaseOptions = { session: ClientSession; signal: AbortSignal };
const batchSize = 40;
const phaseLimit = 8;
const runBudgetMs = 8_000;
const checkpointReserveMs = 500;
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

async function retireAssets(
  db: mongo.Db,
  job: DeletionJob,
  options: PhaseOptions,
) {
  const assets = db.collection<MediaRow>("media_assets");
  const scope =
    job.kind === "WEDDING"
      ? { weddingId: job.target }
      : { ownerUserId: job.target, ownerType: "USER" as const };
  const pending = await assets
    .find({ ...scope, status: { $ne: "DELETING" } }, options)
    .limit(batchSize)
    .toArray();
  if (pending.length) {
    const now = new Date();
    await assets.bulkWrite(
      pending.map((asset) => ({
        updateOne: {
          filter: { ...scope, _id: asset._id, revision: asset.revision },
          update: {
            $set: {
              status: "DELETING" as const,
              cleanupAfter: deletionTime(asset),
              deleteRequestedAt: now,
            },
            $inc: { revision: 1 },
          },
        },
      })),
      options,
    );
    return false;
  }
  return !(await assets.findOne(scope, { projection: { _id: 1 }, ...options }));
}

async function deletePhaseBatch(
  rows: mongo.Collection<{ _id: Types.ObjectId | string }>,
  scope: mongo.Filter<{ _id: Types.ObjectId | string }>,
  options: PhaseOptions,
) {
  const ids = await rows
    .find(scope, { projection: { _id: 1 }, ...options })
    .limit(batchSize)
    .toArray();
  if (ids.length)
    await rows.deleteMany(
      { ...scope, _id: { $in: ids.map(({ _id }) => _id) } },
      options,
    );
  return ids.length < batchSize;
}

async function cleanupPhase(
  db: mongo.Db,
  job: DeletionJob,
  options: PhaseOptions,
) {
  const wedding = job.kind === "WEDDING";
  const collections = wedding ? tenantCollections : accountCollections;
  const parents = db.collection<{
    _id: Types.ObjectId;
    normalizedEmail?: string;
  }>(wedding ? "weddings" : "users");
  const parentScope = {
    _id: job.target,
    [wedding ? "lifecycle" : "status"]: "DELETING",
  };
  const parent = await parents.findOne(parentScope, {
    projection: { _id: 1, normalizedEmail: 1 },
    ...options,
  });
  if (
    !parent ||
    (!wedding && job.kind !== "ACCOUNT") ||
    !Number.isInteger(job.phase) ||
    job.phase < 0 ||
    job.phase > collections.length + 1
  ) {
    const error = new Error("Invalid lifecycle cleanup target or checkpoint");
    error.name = "InvalidLifecycleJob";
    throw error;
  }

  if (job.phase === 0) {
    const assetsGone = await retireAssets(db, job, options);
    if (!assetsGone) return "waiting";
    const settlingEmail =
      wedding &&
      (await db.collection("jobs").findOne(
        {
          weddingId: job.target,
          status: "PROCESSING",
          leaseUntil: { $gt: new Date(Date.now() - 15_000) },
        },
        { projection: { _id: 1 }, ...options },
      ));
    return settlingEmail ? "waiting" : "advanced";
  }

  const collection = collections[job.phase - 1];
  if (collection) {
    const scope = { [wedding ? "weddingId" : "userId"]: job.target };
    return (await deletePhaseBatch(db.collection(collection), scope, options))
      ? "advanced"
      : "continued";
  }

  if (
    !wedding &&
    parent.normalizedEmail &&
    !(await deletePhaseBatch(
      db.collection("password_reset_deliveries"),
      { recipient: parent.normalizedEmail },
      options,
    ))
  ) {
    return "continued";
  }
  await parents.deleteOne(parentScope, options);
  return "completed";
}

export async function processLifecycleDeletion() {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw authUnavailable();
  const deadline = AbortSignal.timeout(runBudgetMs);
  const work = AbortSignal.timeout(runBudgetMs - checkpointReserveMs);
  // Keep lifecycle sockets separate so closing a timed-out commit cannot
  // interrupt the other workers. The driver ignores transaction timeoutMS.
  const client = new mongo.MongoClient(uri, {
    maxPoolSize: 1,
    serverSelectionTimeoutMS: 3_000,
    connectTimeoutMS: 3_000,
    socketTimeoutMS: 2_000,
    maxAdaptiveRetries: 0,
    retryReads: false,
    retryWrites: false,
  });
  let onDeadline: (() => void) | undefined;
  const timedOut = new Promise<never>((_, reject) => {
    onDeadline = () => {
      void client.close().catch(() => {});
      reject(deadline.reason);
    };
    deadline.addEventListener("abort", onDeadline, { once: true });
  });
  try {
    return await Promise.race([
      runLifecycleBatch(client, work, deadline).finally(() => client.close()),
      timedOut,
    ]);
  } finally {
    if (onDeadline) deadline.removeEventListener("abort", onDeadline);
  }
}

async function runLifecycleBatch(
  client: mongo.MongoClient,
  work: AbortSignal,
  deadline: AbortSignal,
) {
  const stats = {
    claimed: 0,
    advanced: 0,
    continued: 0,
    waiting: 0,
    completed: 0,
    failed: 0,
  };
  await client.connect();
  const db = client.db();
  const jobs = db.collection<DeletionJob>("lifecycle_jobs");
  const claimOptions = {
    sort: { nextAt: 1 as const },
    returnDocument: "after" as const,
    maxTimeMS: runBudgetMs - checkpointReserveMs,
    signal: work,
  };
  const retryOptions = { maxTimeMS: checkpointReserveMs, signal: deadline };
  while (stats.claimed < phaseLimit && !work.aborted) {
    const now = new Date();
    const lease = randomUUID();
    const job = await jobs.findOneAndUpdate(
      {
        nextAt: { $lte: now },
        $or: [
          { leaseUntil: { $exists: false } },
          { leaseUntil: { $lte: now } },
        ],
      },
      {
        $set: { lease, leaseUntil: new Date(now.getTime() + 60_000) },
        $inc: { attempts: 1 },
      },
      claimOptions,
    );
    if (!job) break;
    stats.claimed++;
    const fence = { _id: job._id, lease };
    try {
      const outcome = await client.withSession(async (session) => {
        work.throwIfAborted();
        const options = { session, signal: work };
        session.startTransaction({ maxCommitTimeMS: checkpointReserveMs });
        if (
          !(await jobs.findOne(fence, { projection: { _id: 1 }, ...options }))
        )
          return;
        const state = await cleanupPhase(db, job, options);
        if (state === "completed") {
          await jobs.deleteOne(fence, options);
        } else {
          await jobs.updateOne(
            fence,
            {
              $set: {
                phase: job.phase + (state === "advanced" ? 1 : 0),
                // Put progressing work behind other jobs that are already due.
                nextAt: new Date(
                  Date.now() + (state === "waiting" ? 15_000 : 0),
                ),
              },
              $unset: {
                lease: "",
                leaseUntil: "",
                consecutiveFailures: "",
                lastError: "",
              },
            },
            options,
          );
        }
        work.throwIfAborted();
        await session.commitTransaction();
        return state;
      });
      if (outcome) stats[outcome]++;
    } catch (error) {
      stats.failed++;
      const failures = (job.consecutiveFailures ?? 0) + 1;
      const lastError = {
        name: error instanceof Error ? error.name : "UnknownError",
        ...(error instanceof mongo.MongoServerError &&
        typeof error.code === "number"
          ? { code: error.code }
          : {}),
        at: new Date(),
      };
      console.error("Lifecycle cleanup phase failed", {
        kind: job.kind,
        phase: job.phase,
        attempt: job.attempts,
        ...lastError,
      });
      if (deadline.aborted) break;
      try {
        await jobs.updateOne(
          fence,
          {
            $set: {
              consecutiveFailures: failures,
              lastError,
              nextAt: new Date(
                Date.now() +
                  Math.min(900_000, 30_000 * 2 ** Math.min(failures - 1, 5)),
              ),
            },
            $unset: { lease: "", leaseUntil: "" },
          },
          retryOptions,
        );
      } catch (retryError) {
        // A failed checkpoint leaves the original lease available for expiry.
        console.error("Lifecycle cleanup could not record retry", {
          kind: job.kind,
          phase: job.phase,
          attempt: job.attempts,
          error: retryError instanceof Error ? retryError.name : "UnknownError",
        });
      }
    }
  }
  return stats;
}
