import mongoose from "mongoose";
import { migrationDatabaseUri } from "../../src/server/database/database-target.mjs";
import { migrations } from "../../src/server/database/migrations/index.mjs";

let uri;
try {
  uri = migrationDatabaseUri(process.env, process.argv.slice(2));
} catch (error) {
  console.error(error.message);
}
if (!uri) {
  process.exitCode = 1;
} else {
  const connection = mongoose.createConnection(uri, {
    autoCreate: false,
    autoIndex: false,
    serverSelectionTimeoutMS: 5_000,
  });
  try {
    await connection.asPromise();
    const ledger = connection.db.collection("schema_migrations");
    for (const migration of migrations) {
      if (await ledger.findOne({ _id: migration.id })) {
        console.log(`Migration ${migration.id} already applied.`);
        continue;
      }
      for (const [name, indexes] of Object.entries(migration.collections)) {
        await connection.db.collection(name).createIndexes(indexes);
      }
      await ledger.updateOne(
        { _id: migration.id },
        { $setOnInsert: { appliedAt: new Date() } },
        { upsert: true },
      );
      console.log(`Applied migration ${migration.id}.`);
    }
  } catch (error) {
    console.error("Database migration failed", {
      error: error instanceof Error ? error.name : "UnknownError",
      code: typeof error?.code === "number" ? error.code : undefined,
    });
    process.exitCode = 1;
  } finally {
    await connection.close();
  }
}
