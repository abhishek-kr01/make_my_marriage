import "server-only";
import mongoose, { type Connection } from "mongoose";

const database = globalThis as typeof globalThis & {
  mongoConnection?: ReturnType<typeof connect>;
};

async function connect() {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error("MONGODB_URI is missing");
  const autoCreate = process.env.NODE_ENV !== "production";
  const connection = mongoose.createConnection(uri, {
    serverSelectionTimeoutMS: 5_000,
    autoIndex: autoCreate,
    autoCreate,
  });
  try {
    return await connection.asPromise();
  } catch (error) {
    await connection.close().catch(() => {});
    throw error;
  }
}

export function mongoConnection() {
  database.mongoConnection ??= connect().catch((error) => {
    delete database.mongoConnection;
    throw error;
  });
  return database.mongoConnection;
}

export async function discardMongoConnection(connection: Connection) {
  const cached = database.mongoConnection;
  if (
    cached &&
    (await cached.catch(() => undefined)) === connection &&
    database.mongoConnection === cached
  ) {
    delete database.mongoConnection;
  }
  await connection.destroy();
}

export function isDuplicateKey(
  error: unknown,
): error is InstanceType<typeof mongoose.mongo.MongoServerError> {
  return (
    error instanceof mongoose.mongo.MongoServerError && error.code === 11000
  );
}
