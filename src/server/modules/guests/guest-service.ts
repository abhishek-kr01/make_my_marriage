import "server-only";
import { Types, type ClientSession, type mongo } from "mongoose";
import { organizerMutation } from "@/server/modules/organizers/organizer-members";
import { requireWeddingAccess } from "@/server/modules/weddings/wedding-access";
import { dashboardOverview } from "@/server/modules/weddings/dashboard-service";
import type { WeddingRecord } from "@/server/modules/weddings/wedding-store";
import type { SessionIdentity } from "@/server/auth/auth-tokens";
import { planningId } from "@/server/modules/planning/planning-store";
import {
  invalidPlanning,
  planningConflict,
} from "@/server/modules/planning/planning-read";
import type {
  GuestDto,
  GuestFilters,
  GuestInput,
  GuestMatch,
  GuestPatch,
  GuestStats,
  PublicRSVP,
} from "@/shared/contracts/guests";
import {
  guestStore,
  guestMissing,
  findGuest,
  eligibleGuestEvents,
  activeExpiry,
  type GuestRow,
  type GuestCredential,
} from "./guest-store";
import { guestMailStore } from "./guest-mail-store";
import type { DeliveryState } from "@/shared/contracts/guest-mail";

export async function guestMatches(
  userId: string,
  input: Pick<GuestInput, "name" | "email" | "phone">,
) {
  const { wedding } = await requireWeddingAccess(userId);
  const { guests } = await guestStore();
  const normalizeName = (name: string) =>
    name.normalize("NFKC").trim().toLowerCase().replace(/\s+/g, " ");
  const normalizePhone = (phone?: string) => phone?.replace(/\D/g, "") ?? "";
  const name = normalizeName(input.name);
  const phone = normalizePhone(input.phone);
  const matches: GuestMatch[] = [];
  const rows = guests
    .find(
      { weddingId: wedding._id },
      {
        projection: { name: 1, email: 1, phone: 1, category: 1, familySide: 1 },
      },
    )
    .sort({ createdAt: -1, _id: -1 });
  try {
    for await (const row of rows) {
      const matchedBy: GuestMatch["matchedBy"] = [];
      if (normalizeName(row.name) === name) matchedBy.push("name");
      if (input.email && row.email?.toLowerCase() === input.email)
        matchedBy.push("email");
      if (phone && normalizePhone(row.phone) === phone) matchedBy.push("phone");
      if (!matchedBy.length) continue;
      matches.push({
        id: String(row._id),
        name: row.name,
        email: row.email,
        phone: row.phone,
        category: row.category,
        familySide: row.familySide,
        matchedBy,
      });
      if (matches.length === 10) break;
    }
  } finally {
    await rows.close();
  }
  return matches;
}

export function publicRsvp(row: GuestRow, current = true): PublicRSVP {
  return {
    status: row.rsvp.status,
    additionalGuests: row.rsvp.additionalGuests,
    message: row.rsvp.message,
    respondedAt: row.rsvp.respondedAt?.toISOString(),
    revision: row.revision,
    confirmedAttendees:
      current &&
      row.invitationState === "ISSUED" &&
      row.rsvp.status === "ACCEPTED"
        ? 1 + row.rsvp.additionalGuests
        : 0,
  };
}
async function activeGuestIds(wedding: WeddingRecord, rows: GuestRow[]) {
  const { credentials } = await guestStore();
  const candidates = rows.filter((row) => row.invitationState === "ISSUED");
  if (!candidates.length) return new Set<string>();
  const [issued, events] = await Promise.all([
    credentials
      .find({
        weddingId: wedding._id,
        guestId: { $in: candidates.map((row) => row._id) },
        status: "ISSUED",
        credentialVersion: wedding.credentialVersion,
        ...activeExpiry(new Date()),
      })
      .toArray(),
    eligibleGuestEvents(
      wedding._id,
      candidates.flatMap((row) => row.invitedEventIds),
    ),
  ]);
  const generations = new Map(
    issued.map((row) => [String(row.guestId), row.generation]),
  );
  const eligible = new Set(events.map((row) => String(row._id)));
  return new Set(
    candidates
      .filter(
        (row) =>
          generations.get(String(row._id)) === row.invitationGeneration &&
          row.invitedEventIds.some((id) => eligible.has(String(id))),
      )
      .map((row) => String(row._id)),
  );
}
export function guestDto(row: GuestRow, active = false): GuestDto {
  const { revision, confirmedAttendees, ...rsvp } = publicRsvp(row, active);
  return {
    id: String(row._id),
    revision,
    name: row.name,
    email: row.email,
    phone: row.phone,
    category: row.category,
    familySide: row.familySide,
    notes: row.notes,
    invitationMessage: row.invitationMessage,
    invitedEventIds: row.invitedEventIds.map(String),
    maxAdditionalGuests: row.maxAdditionalGuests,
    invitationState: row.invitationState,
    hasActiveInvitation: active,
    confirmedAttendees,
    remindersOptedOut: Boolean(row.remindersOptedOutAt),
    rsvp: { ...rsvp, source: row.rsvp.source },
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}
export async function currentGuestDto(row: GuestRow, wedding: WeddingRecord) {
  return guestDto(
    row,
    (await activeGuestIds(wedding, [row])).has(String(row._id)),
  );
}
export async function listGuests(
  userId: string,
  {
    page,
    limit,
    q,
    category,
    familySide,
    eventId,
    invitationState,
    rsvpStatus,
  }: GuestFilters,
) {
  const { wedding } = await requireWeddingAccess(userId);
  const { guests } = await guestStore();
  const filter: mongo.Filter<GuestRow> = { weddingId: wedding._id };
  if (category) filter.category = category;
  if (familySide) filter.familySide = familySide;
  if (eventId) filter.invitedEventIds = planningId(eventId);
  if (invitationState) filter.invitationState = invitationState;
  if (rsvpStatus) filter["rsvp.status"] = rsvpStatus;
  if (q) {
    const search = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    filter.$or = [{ name: search }, { email: search }, { phone: search }];
  }
  const [rows, total] = await Promise.all([
    guests
      .find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .toArray(),
    guests.countDocuments(filter),
  ]);
  const current = await activeGuestIds(wedding, rows);
  const { deliveries } = await guestMailStore();
  const latest = new Map(
    (
      await deliveries
        .aggregate<{ _id: Types.ObjectId; status: DeliveryState }>([
          {
            $match: {
              weddingId: wedding._id,
              guestId: { $in: rows.map((row) => row._id) },
              purpose: "GUEST_INVITATION",
            },
          },
          { $sort: { createdAt: -1, _id: -1 } },
          { $group: { _id: "$guestId", status: { $first: "$status" } } },
        ])
        .toArray()
    ).map(({ _id, status }) => [String(_id), status]),
  );
  return {
    data: rows.map((row) => ({
      ...guestDto(row, current.has(String(row._id))),
      latestInvitationEmail: latest.get(String(row._id)),
    })),
    meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
  };
}
export async function guestStats(userId: string): Promise<GuestStats> {
  const { wedding } = await requireWeddingAccess(userId);
  const { guests } = await guestStore();
  const [overall, rows] = await Promise.all([
    dashboardOverview(wedding),
    guests
      .find({ weddingId: wedding._id, invitationState: "ISSUED" })
      .toArray(),
  ]);
  const [current, events] = await Promise.all([
    activeGuestIds(wedding, rows),
    eligibleGuestEvents(
      wedding._id,
      rows.flatMap((row) => row.invitedEventIds),
    ),
  ]);
  const byEvent = events.map((event) => {
    const id = String(event._id);
    const groups = rows.filter(
      (row) =>
        current.has(String(row._id)) &&
        row.invitedEventIds.some((item) => String(item) === id),
    );
    return {
      eventId: id,
      issued: groups.length,
      confirmedAttendees: groups.reduce(
        (total, row) => total + publicRsvp(row).confirmedAttendees,
        0,
      ),
    };
  });
  return { ...overall.guests, byEvent };
}
export function checkGuestRevision(row: GuestRow, expected: number) {
  if (row.revision !== expected)
    throw planningConflict(
      "REVISION_CONFLICT",
      "This guest group changed. Reload it before updating.",
    );
}
async function eventIds(
  wedding: WeddingRecord,
  raw: string[],
  session: ClientSession,
) {
  const ids = [...new Set(raw)].map(planningId);
  if (
    ids.length &&
    (await (
      await guestStore()
    ).events.countDocuments(
      { weddingId: wedding._id, _id: { $in: ids } },
      { session },
    )) !== ids.length
  )
    throw guestMissing();
  return ids;
}
export async function newGuestRow(
  wedding: WeddingRecord,
  userId: string,
  input: GuestInput,
  session: ClientSession,
) {
  const {
    invitedEventIds = [],
    email,
    familySide = "UNSPECIFIED",
    maxAdditionalGuests = wedding.settings?.defaultAdditionalGuests ?? 5,
    ...fields
  } = input;
  const now = new Date();
  return {
    ...fields,
    _id: new Types.ObjectId(),
    weddingId: wedding._id,
    createdByUserId: planningId(userId),
    createdAt: now,
    updatedAt: now,
    ...(email ? { email, normalizedEmail: email } : {}),
    revision: 0,
    familySide,
    maxAdditionalGuests,
    invitedEventIds: await eventIds(wedding, invitedEventIds, session),
    invitationState: "DRAFT",
    invitationGeneration: 0,
    rsvp: { status: "PENDING", additionalGuests: 0 },
  } satisfies GuestRow;
}
export function createGuest(identity: SessionIdentity, input: GuestInput) {
  return organizerMutation(identity, false, async ({ wedding }, session) => {
    const { guests } = await guestStore();
    if (
      (await guests.countDocuments({ weddingId: wedding._id }, { session })) >=
      (wedding.limits?.maxGuests ?? 500)
    )
      throw planningConflict(
        "GUEST_LIMIT",
        "This wedding has reached its guest group limit.",
      );
    const row = await newGuestRow(wedding, identity.userId, input, session);
    await guests.insertOne(row, { session });
    return guestDto(row);
  });
}
export function editGuest(
  identity: SessionIdentity,
  id: string,
  input: GuestPatch,
) {
  return organizerMutation(identity, false, async ({ wedding }, session) => {
    const original = await findGuest(wedding._id, id, session);
    checkGuestRevision(original, input.expectedRevision);
    const { guests } = await guestStore();
    const { expectedRevision, confirmEventChange, invitedEventIds, ...patch } =
      input;
    void expectedRevision;
    const next = {
      ...original,
      revision: original.revision + 1,
      updatedAt: new Date(),
    };
    for (const [field, value] of Object.entries(patch)) {
      if (value === null) delete (next as Record<string, unknown>)[field];
      else Object.assign(next, { [field]: value });
    }
    if (input.email === null) delete next.normalizedEmail;
    else if (input.email) next.normalizedEmail = input.email;
    if (next.maxAdditionalGuests < next.rsvp.additionalGuests)
      throw planningConflict(
        "COMPANION_CONFLICT",
        "Update the RSVP before lowering the companion limit.",
      );
    if (invitedEventIds) {
      next.invitedEventIds = await eventIds(wedding, invitedEventIds, session);
      const same =
        next.invitedEventIds.length === original.invitedEventIds.length &&
        next.invitedEventIds.every((item) =>
          original.invitedEventIds.some((old) => old.equals(item)),
        );
      if (!same && original.rsvp.status === "ACCEPTED" && !confirmEventChange)
        throw planningConflict(
          "CONFIRM_EVENT_CHANGE",
          "Confirm changing events for this accepted RSVP.",
        );
      if (
        !same &&
        original.invitationState === "ISSUED" &&
        !(await eligibleGuestEvents(wedding._id, next.invitedEventIds, session))
          .length
      )
        throw invalidPlanning(
          "An issued invitation needs an eligible event. Revoke it first.",
        );
    }
    await guests.replaceOne({ weddingId: wedding._id, _id: next._id }, next, {
      session,
    });
    return { row: next, wedding };
  }).then(({ row, wedding }) => currentGuestDto(row, wedding));
}
export async function removeGuest(
  identity: SessionIdentity,
  id: string,
  expected: number,
) {
  await organizerMutation(identity, false, async ({ wedding }, session) => {
    const row = await findGuest(wedding._id, id, session);
    checkGuestRevision(row, expected);
    const { db, guests, credentials } = await guestStore();
    await credentials.deleteOne(
      { weddingId: wedding._id, guestId: row._id },
      { session },
    );
    await db.collection("email_deliveries").updateMany(
      { weddingId: wedding._id, guestId: row._id, status: "PENDING" },
      {
        $set: { status: "SKIPPED", failureCode: "GUEST_REMOVED" },
        $unset: { encryptedPayload: "" },
      },
      { session },
    );
    await guests.deleteOne(
      { weddingId: wedding._id, _id: row._id },
      { session },
    );
  });
}
export function invitationDto(row: GuestCredential) {
  return {
    guestId: String(row.guestId),
    status: row.status,
    generation: row.generation,
    issuedAt: row.issuedAt.toISOString(),
    expiresAt: row.expiresAt?.toISOString(),
    revokedAt: row.revokedAt?.toISOString(),
  };
}
