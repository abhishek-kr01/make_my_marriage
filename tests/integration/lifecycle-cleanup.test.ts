import { randomUUID } from "node:crypto";
import { mongo, Types } from "mongoose";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  test,
  vi,
} from "vitest";
import {
  discardMongoConnection,
  mongoConnection,
} from "@/server/database/connection";
import { processLifecycleDeletion } from "@/server/jobs/lifecycle-cleanup";

vi.mock("server-only", () => ({}));

const replicaUri = process.env.LIFECYCLE_TEST_MONGODB_URI;
const database = "mmm_lifecycle_test_" + randomUUID().replaceAll("-", "");
let db: mongo.Db;
let connection: Awaited<ReturnType<typeof mongoConnection>>;
const past = () => new Date(Date.now() - 60_000);

async function queue(
  kind: "ACCOUNT" | "WEDDING",
  phase: number,
  nextAt = past(),
) {
  const target = new Types.ObjectId();
  const _id = kind + ":" + target;
  await (kind === "ACCOUNT"
    ? db.collection("users").insertOne({
        _id: target,
        normalizedEmail: target + "@example.invalid",
        status: "DELETING",
      })
    : db
        .collection("weddings")
        .insertOne({ _id: target, lifecycle: "DELETING" }));
  // Deliberately use the old job shape so in-flight jobs can survive a release.
  await db
    .collection<{ _id: string } & mongo.Document>("lifecycle_jobs")
    .insertOne({ _id, target, kind, phase, nextAt });
  return { _id, target };
}

function jobs() {
  return db.collection<{
    _id: string;
    phase: number;
    nextAt: Date;
    lease?: string;
    leaseUntil?: Date;
    attempts?: number;
    consecutiveFailures?: number;
    lastError?: { code?: number };
  }>("lifecycle_jobs");
}

describe.skipIf(!replicaUri)(
  "lifecycle worker on an isolated replica set",
  () => {
    beforeAll(async () => {
      const uri = new URL(replicaUri!);
      if (
        uri.protocol !== "mongodb:" ||
        uri.hostname !== "127.0.0.1" ||
        uri.username ||
        uri.password ||
        !uri.searchParams.has("replicaSet")
      )
        throw new Error("Lifecycle tests require a loopback replica set");
      uri.pathname = "/" + database;
      uri.searchParams.set("appName", database);
      vi.stubEnv("MONGODB_URI", uri.toString());
      connection = await mongoConnection();
      db = connection.db!;
      if (db.databaseName !== database)
        throw new Error("Unexpected test database");
      await jobs().createIndex(
        { nextAt: 1, leaseUntil: 1 },
        { name: "deletion_due" },
      );
    });

    beforeEach(async () => {
      for (const name of [
        "lifecycle_jobs",
        "users",
        "weddings",
        "sessions",
        "email_deliveries",
        "password_reset_deliveries",
        "abuse_reports",
      ])
        await db.collection(name).deleteMany({});
    });

    afterAll(async () => {
      try {
        // An interrupted commit can retain server locks until its transaction expires.
        if (db?.databaseName === database) await db.dropDatabase();
      } finally {
        if (connection) await discardMongoConnection(connection);
        vi.unstubAllEnvs();
      }
    }, 90_000);

    test("caps each run at eight phases and gives older work a turn before large batches", async () => {
      const first = await queue("WEDDING", 1, new Date(0));
      const following = await Promise.all(
        Array.from({ length: 79 }, () => queue("WEDDING", 1)),
      );
      const foreignWeddingId = new Types.ObjectId();
      const deliveries = db.collection("email_deliveries");
      await deliveries.insertMany([
        ...Array.from({ length: 97 }, () => ({ weddingId: first.target })),
        { weddingId: foreignWeddingId },
      ]);
      const started = performance.now();
      const result = await processLifecycleDeletion();
      console.info(
        "Isolated eight-phase batch elapsed ms",
        Math.round(performance.now() - started),
      );
      expect(result).toMatchObject({ claimed: 8, advanced: 7, continued: 1 });
      expect(await deliveries.countDocuments({ weddingId: first.target })).toBe(
        57,
      );
      expect(
        await deliveries.countDocuments({ weddingId: foreignWeddingId }),
      ).toBe(1);
      expect(await jobs().countDocuments({ phase: 2 })).toBe(7);
      expect(
        await jobs().countDocuments({
          _id: { $in: following.map((job) => job._id) },
          attempts: { $exists: false },
        }),
      ).toBe(72);
    });

    test("concurrent invocations respect live leases and reclaim expired leases once", async () => {
      const locked = await queue("ACCOUNT", 2);
      const expired = await queue("ACCOUNT", 2);
      const pending = await queue("ACCOUNT", 2);
      await jobs().updateOne(
        { _id: locked._id },
        { $set: { lease: "live", leaseUntil: new Date(Date.now() + 60_000) } },
      );
      await jobs().updateOne(
        { _id: expired._id },
        { $set: { lease: "expired", leaseUntil: past() } },
      );
      const sessions = db.collection("sessions");
      const control = new Types.ObjectId();
      await sessions.insertMany(
        [locked.target, expired.target, pending.target, control].map(
          (userId) => ({ userId }),
        ),
      );
      const runs = await Promise.all([
        processLifecycleDeletion(),
        processLifecycleDeletion(),
        processLifecycleDeletion(),
      ]);
      expect(runs.reduce((sum, run) => sum + run.completed, 0)).toBe(2);
      expect(await jobs().findOne({ _id: locked._id })).toMatchObject({
        lease: "live",
        phase: 2,
      });
      expect(await jobs().countDocuments()).toBe(1);
      expect(
        await sessions.countDocuments({
          userId: { $in: [locked.target, control] },
        }),
      ).toBe(2);
      expect(
        await sessions.countDocuments({
          userId: { $in: [expired.target, pending.target] },
        }),
      ).toBe(0);
      expect(
        await db
          .collection("users")
          .countDocuments({ _id: { $in: [expired.target, pending.target] } }),
      ).toBe(0);
    });

    test("rolls back a failed checkpoint, records backoff and lets unrelated jobs finish", async () => {
      const blocked = await queue("WEDDING", 1, new Date(0));
      const other = await queue("ACCOUNT", 3);
      const deliveries = db.collection("email_deliveries");
      await deliveries.insertOne({ weddingId: blocked.target });
      const diagnostic = vi
        .spyOn(console, "error")
        .mockImplementation(() => {});
      const validator = (value: mongo.Document) =>
        db.command({ collMod: "lifecycle_jobs", validator: value });
      await validator({
        $or: [{ _id: { $ne: blocked._id } }, { phase: { $lte: 1 } }],
      });
      try {
        const result = await processLifecycleDeletion();
        expect(result).toMatchObject({ failed: 1, completed: 1 });
        const updated = await jobs().findOne({ _id: blocked._id });
        expect(updated).toMatchObject({
          phase: 1,
          consecutiveFailures: 1,
          attempts: 1,
          lastError: { code: 121 },
        });
        expect(updated?.lease).toBeUndefined();
        expect(updated!.nextAt.getTime() - Date.now()).toBeGreaterThan(25_000);
        expect(
          await deliveries.countDocuments({ weddingId: blocked.target }),
        ).toBe(1);
        expect(
          await db.collection("users").countDocuments({ _id: other.target }),
        ).toBe(0);
        expect((await processLifecycleDeletion()).claimed).toBe(0);
        await jobs().updateOne(
          { _id: blocked._id },
          { $set: { nextAt: past() } },
        );
        expect((await processLifecycleDeletion()).failed).toBe(1);
        expect(
          (await jobs().findOne({ _id: blocked._id }))?.consecutiveFailures,
        ).toBe(2);
        expect(
          (await jobs().findOne({ _id: blocked._id }))!.nextAt.getTime() -
            Date.now(),
        ).toBeGreaterThan(55_000);
      } finally {
        await validator({});
        diagnostic.mockRestore();
      }
      await jobs().updateOne(
        { _id: blocked._id },
        { $set: { nextAt: past() } },
      );
      expect((await processLifecycleDeletion()).advanced).toBeGreaterThan(0);
      expect(
        await deliveries.countDocuments({ weddingId: blocked.target }),
      ).toBe(0);
      expect(
        (await jobs().findOne({ _id: blocked._id }))?.lastError,
      ).toBeUndefined();
    });

    test("caps recovery delivery deletion and leaves active tenant data intact", async () => {
      const closing = await queue("ACCOUNT", 3, new Date(0));
      const invalid = await queue("WEDDING", 7);
      await db
        .collection("weddings")
        .updateOne({ _id: invalid.target }, { $set: { lifecycle: "ACTIVE" } });
      await db
        .collection("abuse_reports")
        .insertOne({ weddingId: invalid.target });
      const resetDeliveries = db.collection("password_reset_deliveries");
      await resetDeliveries.insertMany([
        ...Array.from({ length: 41 }, () => ({
          recipient: closing.target + "@example.invalid",
        })),
        { recipient: "another@example.invalid" },
      ]);
      const diagnostic = vi
        .spyOn(console, "error")
        .mockImplementation(() => {});
      try {
        const result = await processLifecycleDeletion();
        expect(result).toMatchObject({ failed: 1, completed: 1, continued: 1 });
        expect(await resetDeliveries.countDocuments()).toBe(1);
        expect(
          await db
            .collection("abuse_reports")
            .countDocuments({ weddingId: invalid.target }),
        ).toBe(1);
        expect(
          await db
            .collection("weddings")
            .countDocuments({ _id: invalid.target, lifecycle: "ACTIVE" }),
        ).toBe(1);
      } finally {
        diagnostic.mockRestore();
      }
    });
    test("continues when the retry checkpoint cannot be saved", async () => {
      const blocked = await queue("WEDDING", 1, new Date(0));
      const other = await queue("ACCOUNT", 3);
      const deliveries = db.collection("email_deliveries");
      await deliveries.insertOne({ weddingId: blocked.target });
      const diagnostic = vi
        .spyOn(console, "error")
        .mockImplementation(() => {});
      const validator = (value: mongo.Document) =>
        db.command({ collMod: "lifecycle_jobs", validator: value });
      await validator({
        $or: [
          { _id: { $ne: blocked._id } },
          { phase: 1, consecutiveFailures: { $exists: false } },
        ],
      });
      try {
        expect(await processLifecycleDeletion()).toMatchObject({
          failed: 1,
          completed: 1,
        });
        expect(
          await deliveries.countDocuments({ weddingId: blocked.target }),
        ).toBe(1);
        expect(await jobs().findOne({ _id: blocked._id })).toMatchObject({
          phase: 1,
          attempts: 1,
          lease: expect.any(String),
        });
        expect(await jobs().findOne({ _id: other._id })).toBeNull();
        expect(diagnostic).toHaveBeenCalledWith(
          "Lifecycle cleanup could not record retry",
          expect.any(Object),
        );
      } finally {
        await validator({});
        diagnostic.mockRestore();
      }
    });

    test.each(["findAndModify", "commitTransaction"])(
      "stops within the budget when %s stalls",
      async (command) => {
        const blocked = await queue("WEDDING", 1);
        const deliveries = db.collection("email_deliveries");
        await deliveries.insertOne({ weddingId: blocked.target });
        const admin = db.admin();
        await admin.command({
          configureFailPoint: "failCommand",
          mode: { times: 1 },
          data: {
            appName: database,
            failCommands: [command],
            blockConnection: true,
            blockTimeMS: 10_500,
            errorCode: 91,
          },
        });
        try {
          const started = performance.now();
          if (command === "findAndModify") {
            await expect(processLifecycleDeletion()).rejects.toMatchObject({
              name: expect.stringMatching(/TimeoutError$/),
            });
          } else {
            const diagnostic = vi
              .spyOn(console, "error")
              .mockImplementation(() => {});
            try {
              expect(await processLifecycleDeletion()).toMatchObject({
                claimed: 1,
                failed: 1,
                advanced: 0,
              });
            } finally {
              diagnostic.mockRestore();
            }
          }
          const elapsed = Math.round(performance.now() - started);
          console.info("Isolated stalled command elapsed ms", command, elapsed);
          expect(elapsed).toBeGreaterThanOrEqual(1_900);
          expect(elapsed).toBeLessThan(8_500);
          expect(
            await deliveries.countDocuments({ weddingId: blocked.target }),
          ).toBe(1);
          expect(await jobs().findOne({ _id: blocked._id })).toMatchObject({
            phase: 1,
          });
        } finally {
          await admin.command({
            configureFailPoint: "failCommand",
            mode: "off",
          });
        }
      },
      15_000,
    );
  },
);
