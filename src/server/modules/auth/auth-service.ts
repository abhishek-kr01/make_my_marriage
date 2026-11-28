import "server-only";
import { hash, verify } from "@node-rs/argon2";
import { Types, type ClientSession } from "mongoose";
import { sessionLifetime } from "@/config/auth-config";
import {
  AuthError,
  sessionRequired,
  sessionRevoked,
} from "@/server/auth/auth-errors";
import { isDuplicateKey } from "@/server/database/connection";
import type { LoginInput, SignupInput } from "@/shared/contracts/auth-input";
import type { MeDTO } from "@/shared/contracts/account-dto";
import { weddingAccess } from "@/server/modules/weddings/wedding-access";
import { limitCredentials, limitRefresh } from "./auth-rate-limit";
import { authStore, type AuthUser } from "./auth-store";
import {
  readToken,
  signSession,
  tokenDigest,
  type SessionIdentity,
} from "@/server/auth/auth-tokens";

const passwordOptions = {
  // The library defaults to Argon2id.
  memoryCost: 19_456,
  timeCost: 2,
  parallelism: 1,
};

export function hashPassword(password: string) {
  return hash(password, passwordOptions);
}
// A precomputed hash at the same cost keeps unknown-account login work comparable.
const dummyHash =
  "$argon2id$v=19$m=19456,t=2,p=1$e5WWUBQqvGsnTimfdlmWJw$MZLieKORr1dFKc25zdvkuNr0GSyHtnz0/XPUniWLYlY";

export function meDto(
  user: AuthUser,
  membership: MeDTO["membership"] = null,
): MeDTO {
  return {
    user: {
      id: user._id.toString(),
      name: user.name,
      email: user.email,
      createdAt: user.createdAt.toISOString(),
      updatedAt: user.updatedAt.toISOString(),
    },
    membership,
    platformOperator: user.platformRole === "OPERATOR",
  };
}

async function accountWithMembership(user: AuthUser) {
  const workspace = await weddingAccess(user._id);
  return meDto(user, workspace.kind === "ready" ? workspace.membership : null);
}

export async function prepareSession(user: AuthUser) {
  const _id = new Types.ObjectId();
  const now = new Date();
  const expiresAt = new Date(
    (Math.floor(now.getTime() / 1000) + sessionLifetime) * 1000,
  );
  const tokens = await signSession(
    {
      userId: user._id.toString(),
      sessionId: _id.toString(),
      authVersion: user.authVersion,
    },
    0,
    expiresAt,
  );
  return {
    tokens,
    session: {
      _id,
      userId: user._id,
      refreshDigest: tokenDigest(tokens.refreshToken),
      generation: 0,
      authVersion: user.authVersion,
      expiresAt,
      lastUsedAt: now,
    },
  };
}

export async function signUp(input: SignupInput) {
  await limitCredentials("signup", input.email);
  const store = await authStore();
  const user = new store.users({
    name: input.name,
    email: input.email,
    normalizedEmail: input.email,
    passwordHash: await hashPassword(input.password),
    lastLoginAt: new Date(),
  });
  const { tokens, session } = await prepareSession(user);
  try {
    await store.connection.transaction(async (transaction) => {
      await user.save({ session: transaction });
      await new store.sessions(session).save({ session: transaction });
    });
  } catch (error) {
    if (isDuplicateKey(error)) {
      throw new AuthError(
        409,
        "CONFLICT",
        "We couldn’t create an account with those details. Try signing in.",
      );
    }
    throw error;
  }
  return { me: meDto(user), tokens };
}

export async function logIn(input: LoginInput) {
  await limitCredentials("login", input.email);
  const { users, sessions } = await authStore();
  const candidate = await users
    .findOne({ normalizedEmail: input.email })
    .select("+passwordHash");
  const valid = await verify(
    candidate?.passwordHash ?? dummyHash,
    input.password,
  );
  const invalidCredentials = new AuthError(
    401,
    "INVALID_CREDENTIALS",
    "The email or password is incorrect.",
  );
  if (!candidate || candidate.status !== "ACTIVE" || !valid)
    throw invalidCredentials;

  const user = await users.findOneAndUpdate(
    {
      _id: candidate._id,
      authVersion: candidate.authVersion,
      status: "ACTIVE",
    },
    { $set: { lastLoginAt: new Date() } },
    { returnDocument: "after" },
  );
  if (!user) throw invalidCredentials;

  const me = await accountWithMembership(user);
  const { tokens, session } = await prepareSession(user);
  await sessions.create(session);
  return { me, tokens };
}

function activeSessionFilter(identity: SessionIdentity) {
  return {
    _id: identity.sessionId,
    userId: identity.userId,
    authVersion: identity.authVersion,
    revokedAt: { $exists: false },
    expiresAt: { $gt: new Date() },
  };
}

async function requireActiveSession(identity: SessionIdentity) {
  const { users, sessions } = await authStore();
  const [user, session] = await Promise.all([
    users.findOne({
      _id: identity.userId,
      authVersion: identity.authVersion,
      status: "ACTIVE",
    }),
    sessions.findOne(activeSessionFilter(identity)),
  ]);
  if (!user || !session) throw sessionRevoked();
  return { user, session };
}

export async function authenticatedAccount(token: string | undefined) {
  const identity = await readToken(token, "access");
  const { user } = await requireActiveSession(identity);
  return { identity, user };
}

export async function currentAccount(token: string | undefined) {
  const { user } = await authenticatedAccount(token);
  return accountWithMembership(user);
}

export async function guardAccountMutation(
  identity: SessionIdentity,
  transaction: ClientSession,
) {
  const { users, sessions } = await authStore();
  // Writes serialize this mutation with account recovery and session revocation.
  const user = await users.updateOne(
    {
      _id: identity.userId,
      status: "ACTIVE",
      authVersion: identity.authVersion,
    },
    { $currentDate: { updatedAt: true } },
    { session: transaction, timestamps: false },
  );
  const session = await sessions.updateOne(
    activeSessionFilter(identity),
    { $currentDate: { lastUsedAt: true } },
    { session: transaction },
  );
  if (!user.matchedCount || !session.matchedCount) throw sessionRevoked();
}

export async function refreshSession(token: string | undefined) {
  if (!token) throw sessionRequired();
  const identity = await readToken(token, "refresh");
  const generation = identity.generation;
  if (typeof generation !== "number") throw sessionRevoked();
  await limitRefresh(identity.sessionId);
  const { user, session } = await requireActiveSession(identity);
  const me = await accountWithMembership(user);
  const { sessions } = await authStore();
  const tokens = await signSession(identity, generation + 1, session.expiresAt);
  const rotated = await sessions.updateOne(
    {
      ...activeSessionFilter(identity),
      generation,
      refreshDigest: tokenDigest(token),
    },
    {
      $inc: { generation: 1 },
      $set: {
        refreshDigest: tokenDigest(tokens.refreshToken),
        lastUsedAt: new Date(),
      },
    },
  );
  if (!rotated.matchedCount) {
    await sessions.updateOne(
      { ...activeSessionFilter(identity), generation: { $gt: generation } },
      { $set: { revokedAt: new Date(), revokeReason: "REUSE" } },
    );
    throw sessionRevoked();
  }
  return { me, tokens };
}

export async function logOut(
  access: string | undefined,
  refresh: string | undefined,
) {
  const parse = async (value: string, purpose: "access" | "refresh") => {
    try {
      return await readToken(value, purpose);
    } catch (error) {
      if (error instanceof AuthError && error.status === 401) return null;
      throw error;
    }
  };
  const identity =
    (refresh && (await parse(refresh, "refresh"))) ||
    (access && (await parse(access, "access")));
  if (!identity) return;

  const { sessions } = await authStore();
  await sessions.updateOne(activeSessionFilter(identity), {
    $set: { revokedAt: new Date(), revokeReason: "LOGOUT" },
  });
}
