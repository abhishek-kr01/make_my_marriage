import "server-only";
import { Types } from "mongoose";
import { AuthError, authUnavailable } from "@/server/auth/auth-errors";
import type { SessionIdentity } from "@/server/auth/auth-tokens";
import { isDuplicateKey } from "@/server/database/connection";
import { guardAccountMutation } from "@/server/modules/auth/auth-service";
import type { WeddingDTO, WeddingInput } from "@/shared/contracts/wedding";
import { requireWeddingAccess } from "./wedding-access";
import { weddingStore, type WeddingRecord } from "./wedding-store";

export function weddingDto(wedding: WeddingRecord): WeddingDTO {
  const { couple, location, settings } = wedding;
  if (!couple || !settings) throw authUnavailable();
  return {
    id: wedding._id.toString(),
    createdAt: wedding.createdAt.toISOString(),
    updatedAt: wedding.updatedAt.toISOString(),
    title: wedding.title,
    couple: {
      partnerOneName: couple.partnerOneName,
      partnerTwoName: couple.partnerTwoName,
    },
    timezone: wedding.timezone,
    weddingDate: wedding.weddingDate ?? undefined,
    location: location
      ? {
          venueName: location.venueName ?? undefined,
          addressLine1: location.addressLine1 ?? undefined,
          addressLine2: location.addressLine2 ?? undefined,
          locality: location.locality ?? undefined,
          city: location.city ?? undefined,
          district: location.district ?? undefined,
          state: location.state ?? undefined,
          postalCode: location.postalCode ?? undefined,
          countryCode: location.countryCode,
          latitude: location.latitude ?? undefined,
          longitude: location.longitude ?? undefined,
          googlePlaceId: location.googlePlaceId ?? undefined,
          mapsUrl: location.mapsUrl ?? undefined,
        }
      : undefined,
    tradition: wedding.tradition ?? undefined,
    description: wedding.description ?? undefined,
    estimatedGuestCount: wedding.estimatedGuestCount ?? undefined,
    status: wedding.status,
    completedAt: wedding.completedAt?.toISOString(),
    retentionUntil: wedding.retentionUntil?.toISOString(),
    coverAssetId: wedding.coverAssetId?.toString(),
    coupleAssetId: wedding.coupleAssetId?.toString(),
    settings: {
      currency: settings.currency,
      rsvpDeadlineAt: settings.rsvpDeadlineAt?.toISOString(),
      defaultAdditionalGuests: settings.defaultAdditionalGuests,
      customExpenseCategories: settings.customExpenseCategories,
      customVendorCategories: settings.customVendorCategories,
      customGuestCategories: settings.customGuestCategories,
      galleryEnabled: settings.galleryEnabled,
      guestUploadsEnabled: settings.guestUploadsEnabled,
      bulkEmailEnabled: settings.bulkEmailEnabled,
    },
  };
}

function existingMembership() {
  return new AuthError(
    409,
    "ACTIVE_WEDDING_EXISTS",
    "Each organizer account can belong to one active wedding at a time.",
  );
}

export async function createWedding(
  identity: SessionIdentity,
  input: WeddingInput,
) {
  const { connection, memberships, weddings } = await weddingStore();
  const userId = new Types.ObjectId(identity.userId);
  try {
    return await connection.transaction(async (session) => {
      await guardAccountMutation(identity, session);
      if (
        await memberships.exists({ userId, status: "ACTIVE" }).session(session)
      ) {
        throw existingMembership();
      }
      const wedding = new weddings({ ...input, createdByUserId: userId });
      await wedding.save({ session });
      await new memberships({
        weddingId: wedding._id,
        userId,
        role: "ADMIN",
        status: "ACTIVE",
        joinedAt: new Date(),
      }).save({ session });
      return weddingDto(wedding.toObject());
    });
  } catch (error) {
    if (isDuplicateKey(error) && error.keyPattern?.userId === 1)
      throw existingMembership();
    throw error;
  }
}

export async function updateWeddingDate(
  identity: SessionIdentity,
  weddingDate: string | null,
) {
  const { connection, weddings } = await weddingStore();
  return connection.transaction(async (session) => {
    await guardAccountMutation(identity, session);
    const access = await requireWeddingAccess(identity.userId, session);
    const updated = await weddings
      .findOneAndUpdate(
        {
          _id: access.wedding._id,
          lifecycle: "ACTIVE",
          membershipVersion: access.wedding.membershipVersion,
        },
        weddingDate
          ? { $set: { weddingDate } }
          : { $unset: { weddingDate: "" } },
        { session, returnDocument: "after" },
      )
      .lean();
    if (!updated)
      throw new AuthError(
        409,
        "REVISION_CONFLICT",
        "Your workspace changed. Reload the overview and try again.",
      );
    return weddingDto(updated);
  });
}
