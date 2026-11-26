import mongoose from "mongoose";
import { organizerAccountsMigration } from "../../src/server/database/migrations/001-organizer-accounts.mjs";

const uri = process.env.MONGODB_URI;
if (!uri) {
  console.error(
    "Supply MONGODB_URI in the command environment for the database you intend to migrate.",
  );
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
    const migration = organizerAccountsMigration;
    if (await ledger.findOne({ _id: migration.id })) {
      console.log(`Migration ${migration.id} already applied.`);
    } else {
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
