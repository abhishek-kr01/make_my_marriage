import "server-only";
import mongoose, { type Connection } from "mongoose";
import { fixtureDatabaseUri } from "./database-target.mjs";

const database = globalThis as typeof globalThis & {
  mongoConnection?: {
    uri: string;
    fixture: boolean;
    ready: Promise<Connection>;
  };
  mongoFixtureConnections?: WeakSet<Connection>;
};

const fixtureConnections = (database.mongoFixtureConnections ??= new WeakSet());

export function usesFixtureIndexes(connection: Connection) {
  return fixtureConnections.has(connection);
}

async function connect(uri: string, fixture: boolean) {
  const connection = mongoose.createConnection(uri, {
    serverSelectionTimeoutMS: 5_000,
    autoIndex: fixture,
    autoCreate: fixture,
  });
  try {
    await connection.asPromise();
    if (fixture) fixtureConnections.add(connection);
    return connection;
  } catch (error) {
    await connection.close().catch(() => {});
    throw error;
  }
}

export async function mongoConnection() {
  const configuredUri = process.env.MONGODB_URI;
  if (!configuredUri) throw new Error("MONGODB_URI is missing");
  const fixtureUri =
    process.env.NODE_ENV === "production"
      ? undefined
      : fixtureDatabaseUri(configuredUri);
  const uri = fixtureUri ?? configuredUri;
  const fixture = Boolean(fixtureUri);
  const previous = database.mongoConnection;
  if (previous?.uri === uri && previous.fixture === fixture)
    return previous.ready;

  const ready = connect(uri, fixture).catch((error) => {
    if (database.mongoConnection?.ready === ready)
      delete database.mongoConnection;
    throw error;
  });
  database.mongoConnection = { uri, fixture, ready };
  // A development environment reload can change the target without restarting Node.
  if (previous)
    void previous.ready
      .then((connection) => connection.destroy())
      .catch(() => {});
  return ready;
}

export async function discardMongoConnection(connection: Connection) {
  const cached = database.mongoConnection;
  if (
    cached &&
    (await cached.ready.catch(() => undefined)) === connection &&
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
