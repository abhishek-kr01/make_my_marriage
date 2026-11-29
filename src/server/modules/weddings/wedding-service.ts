import "server-only";
import { Types } from "mongoose";
import { AuthError, authUnavailable } from "@/server/auth/auth-errors";
import type { SessionIdentity } from "@/server/auth/auth-tokens";
import { mediaStore } from "@/server/modules/media/media-store";
import { isDuplicateKey } from "@/server/database/connection";
import { guardAccountMutation } from "@/server/modules/auth/auth-service";
import { organizerMutation } from "@/server/modules/organizers/organizer-members";
import { planningStore } from "@/server/modules/planning/planning-store";
import type {
  WeddingDTO,
  WeddingInput,
  WeddingPatch,
  WeddingSettingsPatch,
} from "@/shared/contracts/wedding";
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
      customExpenseCategories: settings.customExpenseCategories ?? [],
      customVendorCategories: settings.customVendorCategories ?? [],
      customGuestCategories: settings.customGuestCategories ?? [],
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

export async function updateWedding(
  identity: SessionIdentity,
  input: WeddingPatch,
) {
  const { weddings } = await weddingStore();
  return organizerMutation(identity, false, async ({ wedding }, session) => {
    const { location, ...fields } = input;
    const set: Record<string, unknown> = {};
    const unset: Record<string, ""> = {};
    if (fields.timezone && fields.timezone !== wedding.timezone) {
      const db = await planningStore();
      const timed = await db.collection("events").findOne(
        {
          weddingId: wedding._id,
          $or: [{ startsAt: { $type: "date" } }, { endsAt: { $type: "date" } }],
        },
        { session, projection: { _id: 1 } },
      );
      if (timed)
        throw new AuthError(
          409,
          "TIMEZONE_REVIEW_REQUIRED",
          "Review timed events before changing the wedding time zone. Existing event times were kept.",
        );
    }
    for (const [key, value] of Object.entries(fields)) {
      if (value === null) unset[key] = "";
      else set[key] = value;
    }
    for (const [field, purpose] of [
      ["coverAssetId", "WEDDING_COVER"],
      ["coupleAssetId", "COUPLE_PHOTO"],
    ] as const) {
      const id = input[field];
      if (!id) continue;
      const { assets } = await mediaStore();
      const ready = await assets.findOne(
        {
          _id: new Types.ObjectId(id),
          weddingId: wedding._id,
          purpose,
          status: "AVAILABLE",
          cleanupAfter: { $exists: false },
        },
        { session, projection: { _id: 1 } },
      );
      if (!ready)
        throw new AuthError(
          404,
          "NOT_FOUND",
          "This wedding image is unavailable.",
        );
    }
    if (location === null) unset.location = "";
    else if (location) {
      for (const [key, value] of Object.entries(location)) {
        if (value === null) unset["location." + key] = "";
        else set["location." + key] = value;
      }
      if (
        !wedding.location &&
        !location.countryCode &&
        Object.keys(set).some((key) => key.startsWith("location."))
      )
        set["location.countryCode"] = "IN";
    }
    const updated = await weddings
      .findByIdAndUpdate(
        wedding._id,
        {
          $set: set,
          $unset: unset,
        },
        { session, returnDocument: "after", runValidators: true },
      )
      .lean();
    if (!updated) throw authUnavailable();
    return weddingDto(updated);
  });
}

export async function updateWeddingSettings(
  identity: SessionIdentity,
  input: WeddingSettingsPatch,
) {
  const { weddings } = await weddingStore();
  return organizerMutation(identity, false, async ({ wedding }, session) => {
    const set: Record<string, unknown> = {};
    const unset: Record<string, ""> = {};
    for (const [key, value] of Object.entries(input)) {
      const path = "settings." + key;
      if (value === null) unset[path] = "";
      else
        set[path] =
          key === "rsvpDeadlineAt" && typeof value === "string"
            ? new Date(value)
            : value;
    }
    const updated = await weddings
      .findByIdAndUpdate(
        wedding._id,
        {
          $set: set,
          $unset: unset,
          ...(input.rsvpDeadlineAt !== undefined && {
            $inc: { accessVersion: 1 },
          }),
        },
        { session, returnDocument: "after", runValidators: true },
      )
      .lean();
    if (!updated) throw authUnavailable();
    return weddingDto(updated);
  });
}

export async function completeWedding(identity: SessionIdentity) {
  const { weddings } = await weddingStore();
  return organizerMutation(identity, true, async ({ wedding }, session) => {
    if (wedding.status === "COMPLETED") return weddingDto(wedding);
    const updated = await weddings
      .findByIdAndUpdate(
        wedding._id,
        {
          $set: { status: "COMPLETED", completedAt: new Date() },
        },
        { session, returnDocument: "after" },
      )
      .lean();
    if (!updated) throw authUnavailable();
    return weddingDto(updated);
  });
}
