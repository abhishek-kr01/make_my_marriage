import { afterEach, expect, test, vi } from "vitest";
import {
  discardMongoConnection,
  mongoConnection,
  usesFixtureIndexes,
} from "@/server/database/connection";

const { open } = vi.hoisted(() => ({ open: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("mongoose", () => ({ default: { createConnection: open } }));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

test("local Atlas uses the configured URI without automatic schema writes", async () => {
  const atlas = "mongodb+srv://example.mongodb.net/weddings?retryWrites=true";
  vi.stubEnv("NODE_ENV", "development");
  vi.stubEnv("MONGODB_URI", atlas);
  const connection = {
    asPromise: vi.fn(),
    destroy: vi.fn().mockResolvedValue(undefined),
  };
  connection.asPromise.mockResolvedValue(connection);
  open.mockReturnValue(connection);

  const active = await mongoConnection();
  expect(active).toBe(connection);
  expect(usesFixtureIndexes(active)).toBe(false);
  expect(open).toHaveBeenCalledWith(
    atlas,
    expect.objectContaining({ autoCreate: false, autoIndex: false }),
  );
  await discardMongoConnection(active);
});

test("pins the actual fixture connection before allowing schema initialization", async () => {
  vi.stubEnv("NODE_ENV", "development");
  const seed = "mongodb://127.0.0.1:27018/mmm_ci?replicaSet=mmm-ci";
  vi.stubEnv("MONGODB_URI", seed);
  const connection = {
    asPromise: vi.fn(),
    destroy: vi.fn().mockResolvedValue(undefined),
  };
  connection.asPromise.mockResolvedValue(connection);
  open.mockReturnValue(connection);

  const active = await mongoConnection();
  expect(usesFixtureIndexes(active)).toBe(true);
  expect(open).toHaveBeenCalledWith(
    seed + "&directConnection=true",
    expect.objectContaining({ autoCreate: true, autoIndex: true }),
  );
  await discardMongoConnection(active);
});

test("replaces a cached Atlas connection without giving it fixture permissions", async () => {
  vi.stubEnv("NODE_ENV", "development");
  const atlas = "mongodb+srv://example.mongodb.net/weddings";
  const seed = "mongodb://127.0.0.1:27018/mmm_ci?replicaSet=mmm-ci";
  const first = {
    asPromise: vi.fn().mockResolvedValue(undefined),
    destroy: vi.fn().mockResolvedValue(undefined),
  };
  const second = {
    asPromise: vi.fn().mockResolvedValue(undefined),
    destroy: vi.fn().mockResolvedValue(undefined),
  };
  open.mockReturnValueOnce(first).mockReturnValueOnce(second);

  vi.stubEnv("MONGODB_URI", atlas);
  const shared = await mongoConnection();
  expect(await mongoConnection()).toBe(shared);
  vi.stubEnv("MONGODB_URI", seed);
  const fixture = await mongoConnection();
  expect(fixture).toBe(second);
  expect(await mongoConnection()).toBe(fixture);
  expect(usesFixtureIndexes(shared)).toBe(false);
  expect(usesFixtureIndexes(fixture)).toBe(true);
  expect(first.destroy).toHaveBeenCalledOnce();
  expect(open).toHaveBeenCalledTimes(2);
  await discardMongoConnection(fixture);
});
