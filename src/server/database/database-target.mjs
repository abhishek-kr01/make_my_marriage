export function fixtureDatabaseUri(value) {
  const url = parseUri(value);
  if (
    url?.protocol !== "mongodb:" ||
    url.hostname !== "127.0.0.1" ||
    url.username ||
    url.password ||
    url.hash ||
    !/^\/[\w-]+$/.test(url.pathname) ||
    !url.searchParams.get("replicaSet") ||
    [...url.searchParams.keys()].some(
      (key) => !["replicaSet", "directConnection", "appName"].includes(key),
    )
  )
    return undefined;

  // Prevent replica-set discovery from replacing the explicit loopback target.
  url.searchParams.set("directConnection", "true");
  return url.href;
}

function parseUri(value) {
  try {
    return value ? new URL(value) : undefined;
  } catch {
    return undefined;
  }
}

function atlasDatabaseName(value) {
  const url = parseUri(value);
  if (
    url?.protocol === "mongodb+srv:" &&
    url.hostname.endsWith(".mongodb.net") &&
    /^\/[\w-]+$/.test(url.pathname)
  )
    return url.pathname.slice(1);
}

export function migrationDatabaseUri(env, args) {
  if (!args.length) {
    const uri = fixtureDatabaseUri(env.MONGODB_URI);
    if (uri) return uri;
    throw new Error(
      "Migration rehearsal requires an explicit loopback replica-set URI.",
    );
  }
  if (
    args.length !== 1 ||
    args[0] !== "--shared" ||
    !env.MIGRATION_TARGET_DB ||
    atlasDatabaseName(env.MIGRATION_MONGODB_URI) !== env.MIGRATION_TARGET_DB
  )
    throw new Error(
      "Shared migration requires --shared, MIGRATION_MONGODB_URI and the exact MIGRATION_TARGET_DB.",
    );

  return env.MIGRATION_MONGODB_URI;
}
