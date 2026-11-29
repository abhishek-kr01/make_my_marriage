import "server-only";
import { verify } from "@node-rs/argon2";
import { Types, type ClientSession } from "mongoose";
import type { z } from "zod";
import { AuthError, sessionRevoked } from "@/server/auth/auth-errors";
import type { SessionIdentity } from "@/server/auth/auth-tokens";
import { mediaDownload } from "@/server/modules/media/media-projection";
import { mediaStore } from "@/server/modules/media/media-store";
import type { ProfileDTO, profilePatch } from "@/shared/contracts/auth-input";
import { consume } from "./auth-rate-limit";
import { guardAccountMutation, hashPassword } from "./auth-service";
import { authStore, type AuthUser } from "./auth-store";

export async function verifyCurrentPassword(
  identity: SessionIdentity,
  password: string,
) {
  await consume("reauthenticate", identity.userId, 8);
  const { users } = await authStore();
  const user = await users
    .findOne({
      _id: identity.userId,
      status: "ACTIVE",
      authVersion: identity.authVersion,
    })
    .select("+passwordHash");
  if (!user) throw sessionRevoked();
  if (!(await verify(user.passwordHash, password)))
    throw new AuthError(
      401,
      "INVALID_CREDENTIALS",
      "The current password is incorrect.",
    );
}

export async function revokeAccountCredentials(
  id: Types.ObjectId,
  reason: string,
  session: ClientSession,
) {
  const { sessions, resetTokens } = await authStore();
  const now = new Date();
  await sessions.updateMany(
    { userId: id, revokedAt: { $exists: false } },
    { $set: { revokedAt: now, revokeReason: reason } },
    { session },
  );
  await resetTokens.updateMany(
    {
      userId: id,
      revokedAt: { $exists: false },
      consumedAt: { $exists: false },
    },
    { $set: { revokedAt: now } },
    { session },
  );
}

export async function changePassword(
  identity: SessionIdentity,
  input: { currentPassword: string; newPassword: string },
) {
  await verifyCurrentPassword(identity, input.currentPassword);
  const passwordHash = await hashPassword(input.newPassword);
  const { connection, users } = await authStore();
  await connection.transaction(async (session) => {
    await guardAccountMutation(identity, session);
    const id = new Types.ObjectId(identity.userId);
    await users.updateOne(
      { _id: id },
      {
        $set: { passwordHash, passwordChangedAt: new Date() },
        $inc: { authVersion: 1 },
      },
      { session },
    );
    await revokeAccountCredentials(id, "PASSWORD_CHANGE", session);
  });
}

export async function profileDto(user: AuthUser): Promise<ProfileDTO> {
  let profileImageUrl: string | undefined;
  if (user.profileAssetId) {
    const { assets } = await mediaStore();
    const asset = await assets.findOne({
      _id: user.profileAssetId,
      ownerType: "USER",
      ownerUserId: user._id,
      purpose: "PROFILE",
      status: "AVAILABLE",
      cleanupAfter: { $exists: false },
    });
    if (asset?.variants?.original)
      profileImageUrl = (await mediaDownload(asset, "original", false)).url;
  }
  return {
    id: String(user._id),
    name: user.name,
    email: user.email,
    createdAt: user.createdAt.toISOString(),
    updatedAt: user.updatedAt.toISOString(),
    profileAssetId: user.profileAssetId?.toString(),
    profileImageUrl,
  };
}

export async function updateProfile(
  identity: SessionIdentity,
  input: z.output<typeof profilePatch>,
) {
  const { connection, users } = await authStore();
  const user = await connection.transaction(async (session) => {
    await guardAccountMutation(identity, session);
    const id = new Types.ObjectId(identity.userId);
    if (input.profileAssetId) {
      const { assets } = await mediaStore();
      const asset = await assets.findOne(
        {
          _id: new Types.ObjectId(input.profileAssetId),
          ownerType: "USER",
          ownerUserId: id,
          purpose: "PROFILE",
          status: "AVAILABLE",
          cleanupAfter: { $exists: false },
        },
        { session, projection: { _id: 1 } },
      );
      if (!asset)
        throw new AuthError(
          404,
          "NOT_FOUND",
          "This profile image is unavailable.",
        );
    }
    const old = await users.findById(id).session(session).lean();
    if (!old) throw sessionRevoked();
    if (
      input.profileAssetId !== undefined &&
      old.profileAssetId &&
      String(old.profileAssetId) !== input.profileAssetId
    ) {
      const { assets } = await mediaStore();
      const now = new Date();
      await assets.updateOne(
        {
          _id: old.profileAssetId,
          ownerType: "USER",
          ownerUserId: id,
          purpose: "PROFILE",
          status: "AVAILABLE",
        },
        [
          {
            $set: {
              status: "DELETING",
              cleanupAfter: { $ifNull: ["$stagingCleanupAt", now] },
              updatedAt: now,
              revision: { $add: ["$revision", 1] },
            },
          },
        ],
        { session },
      );
    }
    const updated = await users
      .findByIdAndUpdate(
        id,
        {
          $set: {
            ...(input.name !== undefined && { name: input.name }),
            ...(input.profileAssetId && {
              profileAssetId: input.profileAssetId,
            }),
          },
          ...(input.profileAssetId === null && {
            $unset: { profileAssetId: "" },
          }),
        },
        { session, returnDocument: "after", runValidators: true },
      )
      .lean();
    if (!updated) throw sessionRevoked();
    return updated;
  });
  return profileDto(user);
}
