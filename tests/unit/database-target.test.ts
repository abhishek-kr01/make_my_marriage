import { describe, expect, test } from "vitest";
import {
  fixtureDatabaseUri,
  migrationDatabaseUri,
} from "@/server/database/database-target.mjs";
const atlas = "mongodb+srv://example.mongodb.net/weddings";
const fixture = "mongodb://127.0.0.1:27018/mmm_ci?replicaSet=mmm-ci";

describe("shared database safeguards", () => {
  test("allows only explicit loopback fixtures and disables replica discovery", () => {
    const uri = new URL(fixtureDatabaseUri(fixture)!);
    expect(uri.searchParams.get("directConnection")).toBe("true");
    for (const unsafe of [
      undefined,
      atlas,
      "mongodb://127.0.0.1:27018/?replicaSet=mmm-ci",
      "mongodb://127.0.0.1:27018/fixture",
      fixture + "&proxyHost=example.com",
      fixture.replace("127.0.0.1", "127.0.0.1@example.com"),
    ])
      expect(fixtureDatabaseUri(unsafe)).toBeUndefined();
  });

  test("rejects inherited Atlas credentials and mismatched shared migrations", () => {
    expect(() => migrationDatabaseUri({ MONGODB_URI: atlas }, [])).toThrow(
      "loopback",
    );
    expect(migrationDatabaseUri({ MONGODB_URI: fixture }, [])).toContain(
      "directConnection=true",
    );
    const explicit = {
      MIGRATION_MONGODB_URI: atlas,
      MIGRATION_TARGET_DB: "weddings",
    };
    expect(() => migrationDatabaseUri(explicit, [])).toThrow();
    expect(() =>
      migrationDatabaseUri({ ...explicit, MIGRATION_TARGET_DB: "wrong" }, [
        "--shared",
      ]),
    ).toThrow("exact MIGRATION_TARGET_DB");
    expect(migrationDatabaseUri(explicit, ["--shared"])).toBe(atlas);
  });
});
