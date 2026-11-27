import "server-only";
import { randomBytes } from "node:crypto";
import { Types } from "mongoose";
import { authConfig } from "@/config/auth-config";
import { AuthError } from "@/server/auth/auth-errors";
import { limitRecoveryRequest, limitResetAttempt } from "./auth-rate-limit";
import { hashPassword } from "./auth-service";
import { authStore } from "./auth-store";
import { tokenDigest } from "@/server/auth/auth-tokens";
import { recoveryConfig } from "@/config/recovery-config";
import { encryptRecoveryToken } from "@/server/auth/recovery-secret";
import { weddingStore } from "@/server/modules/weddings/wedding-store";

const minute = 60_000;
const tokenLifetime = 15 * minute;

function invalidLink() {
  return new AuthError(
    404,
    "RESET_LINK_INVALID",
    "This reset link is no longer valid.",
  );
}

export async function requestPasswordReset(email: string) {
  const { origin } = authConfig();
  const { sender, key } = recoveryConfig();
  await limitRecoveryRequest(email);
  const { connection, users, resetTokens, resetDeliveries } = await authStore();
  const now = new Date();
  const id = new Types.ObjectId();
  const value = randomBytes(32).toString("base64url");
  const digest = tokenDigest(value);
  const encryptedToken = encryptRecoveryToken(value, key, id.toString());
  const expiresAt = new Date(now.getTime() + tokenLifetime);

  return connection.transaction(async (session) => {
    const account = await users.findOneAndUpdate(
      {
        normalizedEmail: email,
        status: "ACTIVE",
        $or: [
          { passwordResetRequestedAt: { $exists: false } },
          {
            passwordResetRequestedAt: {
              $lte: new Date(now.getTime() - minute),
            },
          },
        ],
      },
      { $set: { passwordResetRequestedAt: now } },
      { session, timestamps: false },
    );
    if (!account) return null;
    await resetTokens.updateMany(
      {
        userId: account._id,
        consumedAt: { $exists: false },
        revokedAt: { $exists: false },
      },
      { $set: { revokedAt: now } },
      { session },
    );
    await resetTokens.create(
      [
        {
          _id: id,
          userId: account._id,
          authVersion: account.authVersion,
          tokenDigest: digest,
          expiresAt,
        },
      ],
      { session },
    );
    await resetDeliveries.create(
      [
        {
          _id: id,
          encryptedToken,
          recipient: account.email,
          sender,
          origin,
          state: "PENDING",
          attempts: 0,
          expiresAt,
          purgeAt: new Date(expiresAt.getTime() + 7 * 24 * 60 * minute),
          nextAttemptAt: now,
        },
      ],
      { session },
    );
    return id;
  });
}

function usableToken(digest: string) {
  return {
    tokenDigest: digest,
    consumedAt: { $exists: false },
    revokedAt: { $exists: false },
    expiresAt: { $gt: new Date() },
  };
}

async function findValidToken(digest: string) {
  const { resetTokens, users } = await authStore();
  const token = await resetTokens.findOne(usableToken(digest));
  if (
    !token ||
    !(await users.exists({
      _id: token.userId,
      status: "ACTIVE",
      authVersion: token.authVersion,
    }))
  ) {
    throw invalidLink();
  }
  return token;
}

export async function checkPasswordReset(value: string) {
  const digest = tokenDigest(value);
  await limitResetAttempt("check", digest);
  await findValidToken(digest);
}

export async function resetPassword(value: string, password: string) {
  const digest = tokenDigest(value);
  await limitResetAttempt("reset", digest);
  await findValidToken(digest);
  const passwordHash = await hashPassword(password);
  const { connection, resetTokens, users, sessions } = await authStore();
  const { memberships, weddings } = await weddingStore();
  await connection.transaction(async (session) => {
    const now = new Date();
    const token = await resetTokens.findOneAndUpdate(
      usableToken(digest),
      { $set: { consumedAt: now } },
      { session },
    );
    if (!token) throw invalidLink();

    const previous = await users.findOneAndUpdate(
      { _id: token.userId, status: "ACTIVE", authVersion: token.authVersion },
      {
        $set: {
          passwordHash,
          passwordChangedAt: now,
          emailOwnershipProvenAt: now,
        },
        $inc: { authVersion: 1 },
      },
      { session, returnDocument: "before" },
    );
    if (!previous) throw invalidLink();

    if (!previous.emailOwnershipProvenAt) {
      const held = await memberships.findOneAndUpdate(
        {
          userId: token.userId,
          status: "ACTIVE",
          accessHeldAt: { $exists: false },
        },
        { $set: { accessHeldAt: now } },
        { session },
      );
      if (held) {
        await weddings.updateOne(
          { _id: held.weddingId },
          { $inc: { membershipVersion: 1 } },
          { session },
        );
      }
    }

    await sessions.updateMany(
      { userId: token.userId, revokedAt: { $exists: false } },
      { $set: { revokedAt: now, revokeReason: "PASSWORD_RESET" } },
      { session },
    );
  });
}
