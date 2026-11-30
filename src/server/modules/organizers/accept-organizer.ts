import "server-only";
import type { z } from "zod";
import { AuthError } from "@/server/auth/auth-errors";
import { tokenDigest } from "@/server/auth/auth-tokens";
import { isDuplicateKey } from "@/server/database/connection";
import { consume } from "@/server/modules/auth/auth-rate-limit";
import {
  authenticatedAccount,
  guardAccountMutation,
  hashPassword,
  meDto,
  prepareSession,
} from "@/server/modules/auth/auth-service";
import { authStore } from "@/server/modules/auth/auth-store";
import { weddingStore } from "@/server/modules/weddings/wedding-store";
import type { acceptOrganizerInput } from "@/shared/contracts/organizers";
import {
  activeMembershipConflict,
  checkOrganizerCapacity,
  findInvitation,
  invitationRetentionMs,
  invitationUnavailable,
} from "./organizer-invitations";
import { lockWedding } from "./organizer-members";
import { organizerStore } from "./organizer-store";

export async function acceptInvitation(
  accessToken: string | undefined,
  input: z.infer<typeof acceptOrganizerInput>,
) {
  const digest = tokenDigest(input.token);
  await consume("organizer-accept", "global", 60);
  await consume("organizer-accept", digest, 10);
  await findInvitation(digest);
  const signedIn = await authenticatedAccount(accessToken).catch(
    (error: unknown) => {
      if (error instanceof AuthError && error.status === 401) return null;
      throw error;
    },
  );
  const passwordHash = input.newPassword
    ? await hashPassword(input.newPassword)
    : undefined;
  const { invitations, connection } = await organizerStore();
  const { memberships, weddings } = await weddingStore();
  const { users, sessions } = await authStore();

  try {
    const result = await connection.transaction(async (session) => {
      const { invitation, wedding } = await findInvitation(digest, session);
      if (
        signedIn &&
        signedIn.user.normalizedEmail !== invitation.normalizedRecipientEmail
      ) {
        throw new AuthError(
          403,
          "ACCOUNT_MISMATCH",
          "Sign out and continue with the email on this invitation.",
        );
      }
      if (signedIn) await guardAccountMutation(signedIn.identity, session);
      let user = await users
        .findOne({ normalizedEmail: invitation.normalizedRecipientEmail })
        .session(session);
      if (user && user.status !== "ACTIVE") throw invitationUnavailable();
      const now = new Date();
      let needsSession = false;

      if (user?.emailOwnershipProvenAt) {
        if (
          !signedIn ||
          !signedIn.user._id.equals(user._id) ||
          passwordHash ||
          input.name
        ) {
          throw new AuthError(
            401,
            "INVITATION_SIGN_IN_REQUIRED",
            "Sign in with the invited email and confirm the invitation.",
          );
        }
      } else if (user) {
        if (!passwordHash || input.name)
          throw new AuthError(
            422,
            "INVITATION_CREDENTIALS_REQUIRED",
            "Verify the invited email by setting a new password to continue.",
          );
        user.passwordHash = passwordHash;
        user.passwordChangedAt = now;
        user.emailOwnershipProvenAt = now;
        user.lastLoginAt = now;
        user.authVersion++;
        await user.save({ session });
        await sessions.updateMany(
          { userId: user._id, revokedAt: { $exists: false } },
          { $set: { revokedAt: now, revokeReason: "MAILBOX_CLAIM" } },
          { session },
        );
        const held = await memberships.findOneAndUpdate(
          { userId: user._id, status: "ACTIVE" },
          { $set: { accessHeldAt: now } },
          { session },
        );
        if (held) {
          await weddings.updateOne(
            { _id: held.weddingId },
            { $inc: { membershipVersion: 1 } },
            { session },
          );
          return null;
        }
        needsSession = true;
      } else {
        if (!passwordHash || !input.name)
          throw new AuthError(
            422,
            "INVITATION_NAME_REQUIRED",
            "Create your organizer account with your name and a password to join.",
          );
        user = new users({
          name: input.name,
          email: invitation.recipientEmail,
          normalizedEmail: invitation.normalizedRecipientEmail,
          passwordHash,
          emailOwnershipProvenAt: now,
          lastLoginAt: now,
        });
        await user.save({ session });
        needsSession = true;
      }

      if (
        await memberships
          .exists({ userId: user._id, status: "ACTIVE" })
          .session(session)
      )
        throw activeMembershipConflict();
      await lockWedding(wedding, session);
      await checkOrganizerCapacity(wedding, session);
      const consumed = await invitations.updateOne(
        {
          _id: invitation._id,
          weddingId: wedding._id,
          tokenDigest: digest,
          status: "PENDING",
          expiresAt: { $gt: new Date() },
        },
        {
          $set: {
            status: "ACCEPTED",
            acceptedAt: now,
            acceptedByUserId: user._id,
            updatedAt: now,
            purgeAt: new Date(now.getTime() + invitationRetentionMs),
          },
        },
        { session },
      );
      if (!consumed.matchedCount) throw invitationUnavailable();
      const membership = new memberships({
        weddingId: wedding._id,
        userId: user._id,
        role: invitation.role,
        status: "ACTIVE",
        joinedAt: now,
        invitedByUserId: invitation.invitedByUserId,
      });
      await membership.save({ session });
      const fresh = needsSession ? await prepareSession(user) : undefined;
      if (fresh) await new sessions(fresh.session).save({ session });
      return {
        me: meDto(user, {
          id: membership._id.toString(),
          weddingId: wedding._id.toString(),
          weddingTitle: wedding.title,
          role: membership.role,
        }),
        tokens: fresh?.tokens,
      };
    });
    if (!result)
      throw new AuthError(
        409,
        "OWNERSHIP_CONFLICT",
        "We secured your account. Contact support to resolve the wedding access conflict.",
      );
    return result;
  } catch (error) {
    if (isDuplicateKey(error)) {
      // A different transaction may have consumed the same link or created an account.
      await findInvitation(digest);
      throw new AuthError(
        409,
        "INVITATION_CONFLICT",
        "Your account changed while joining. Try again with the same invitation.",
      );
    }
    throw error;
  }
}
