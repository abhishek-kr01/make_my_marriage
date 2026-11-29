import "server-only";
import { randomBytes } from "node:crypto";
import { Types, type ClientSession } from "mongoose";
import { authConfig } from "@/config/auth-config";
import { AuthError, authUnavailable } from "@/server/auth/auth-errors";
import { tokenDigest, type SessionIdentity } from "@/server/auth/auth-tokens";
import {
  encryptRecoveryToken,
  decryptRecoveryToken,
} from "@/server/auth/recovery-secret";
import { consume } from "@/server/modules/auth/auth-rate-limit";
import { organizerMutation } from "@/server/modules/organizers/organizer-members";
import {
  weddingStore,
  withinWeddingRetention,
  type WeddingRecord,
} from "@/server/modules/weddings/wedding-store";
import {
  planningId,
  type PlanningRow,
} from "@/server/modules/planning/planning-store";
import {
  invalidPlanning,
  planningConflict,
} from "@/server/modules/planning/planning-read";
import {
  publicEvent,
  visibleStreams,
} from "@/server/modules/websites/livestream-service";
import { invitationWebsiteLink } from "@/server/modules/websites/website-service";
import {
  guestToken,
  type GuestInvitationView,
  type OrganizerResponse,
} from "@/shared/contracts/guests";
import {
  checkGuestRevision,
  currentGuestDto,
  invitationDto,
  publicRsvp,
} from "./guest-service";
import {
  activeExpiry,
  eligibleGuestEvents,
  findGuest,
  guestMissing,
  guestStore,
  type GuestCredential,
  type GuestRow,
} from "./guest-store";

const keyForGuest = () => {
  const key = Buffer.from(process.env.GUEST_INVITATION_KEY ?? "", "base64url");
  if (key.length !== 32) throw authUnavailable();
  return key;
};
const aad = (row: GuestCredential) =>
  [row.weddingId, row.guestId, row.generation].join("/");
async function currentCredential(
  wedding: WeddingRecord,
  row: GuestRow,
  session?: ClientSession,
) {
  if (row.invitationState !== "ISSUED") return null;
  return (await guestStore()).credentials.findOne(
    {
      weddingId: wedding._id,
      guestId: row._id,
      generation: row.invitationGeneration,
      status: "ISSUED",
      credentialVersion: wedding.credentialVersion,
      ...activeExpiry(new Date()),
    },
    { session },
  );
}

export async function invitationDetails(
  wedding: WeddingRecord,
  guestId: string,
) {
  const row = await findGuest(wedding._id, guestId);
  const invitation = await (
    await guestStore()
  ).credentials.findOne({ weddingId: wedding._id, guestId: row._id });
  return invitation ? invitationDto(invitation) : null;
}
function linkExpired(wedding: WeddingRecord) {
  const days = Number(process.env.GUEST_INVITATION_VALIDITY_DAYS);
  const configured =
    Number.isSafeInteger(days) && days > 0 && days <= 365
      ? Date.now() + days * 86_400_000
      : undefined;
  const retention = wedding.retentionUntil?.getTime();
  const values = [configured, retention].filter(
    (value): value is number => value !== undefined,
  );
  return values.length ? new Date(Math.min(...values)) : undefined;
}
async function issue(
  wedding: WeddingRecord,
  guest: GuestRow,
  session: ClientSession,
  operation: "issue" | "rotate",
) {
  const { guests, credentials } = await guestStore();
  if (
    !(await eligibleGuestEvents(wedding._id, guest.invitedEventIds, session))
      .length
  )
    throw invalidPlanning(
      "Assign at least one scheduled or completed guest-visible event.",
    );
  const existing = await credentials.findOne(
    { weddingId: wedding._id, guestId: guest._id },
    { session },
  );
  if (operation === "issue" && existing) {
    if (await currentCredential(wedding, guest, session))
      return { data: invitationDto(existing), created: false };
    throw planningConflict(
      "ROTATE_REQUIRED",
      "Generate a fresh link for this invitation.",
    );
  }
  if (operation === "rotate" && !existing) throw guestMissing();
  const token = randomBytes(32).toString("base64url");
  const issuedAt = new Date();
  const expiresAt = linkExpired(wedding);
  if (expiresAt && expiresAt <= issuedAt) throw guestMissing();
  const next: GuestCredential = {
    _id: existing?._id ?? new Types.ObjectId(),
    weddingId: wedding._id,
    guestId: guest._id,
    credentialVersion: wedding.credentialVersion,
    tokenDigest: tokenDigest(token),
    keyVersion: "1",
    generation: guest.invitationGeneration + 1,
    issuedAt,
    status: "ISSUED",
    ...(expiresAt ? { expiresAt } : {}),
  };
  next.encryptedToken = encryptRecoveryToken(token, keyForGuest(), aad(next));
  await credentials.replaceOne(
    { weddingId: wedding._id, guestId: guest._id },
    next,
    { session, upsert: true },
  );
  await guests.updateOne(
    { _id: guest._id, weddingId: wedding._id },
    {
      $set: {
        invitationGeneration: next.generation,
        invitationState: "ISSUED",
        updatedAt: issuedAt,
      },
      $inc: { revision: 1 },
    },
    { session },
  );
  return { data: invitationDto(next), created: true };
}
export function issueInvitation(
  identity: SessionIdentity,
  id: string,
  operation: "issue" | "rotate",
) {
  return organizerMutation(identity, false, async ({ wedding }, session) =>
    issue(
      wedding,
      await findGuest(wedding._id, id, session),
      session,
      operation,
    ),
  );
}
export function issueInvitations(identity: SessionIdentity, ids: string[]) {
  return organizerMutation(identity, false, async ({ wedding }, session) => {
    const rows = [];
    for (const id of new Set(ids))
      rows.push(await findGuest(wedding._id, id, session));
    const items = [];
    for (const row of rows) {
      try {
        await issue(wedding, row, session, "issue");
        items.push({ guestId: String(row._id), status: "ISSUED" as const });
      } catch (error) {
        if (!(error instanceof AuthError) || ![409, 422].includes(error.status))
          throw error;
        items.push({
          guestId: String(row._id),
          status: "SKIPPED" as const,
          code: error.code,
        });
      }
    }
    return { items };
  });
}
export function revokeInvitation(identity: SessionIdentity, id: string) {
  return organizerMutation(identity, false, async ({ wedding }, session) => {
    const guest = await findGuest(wedding._id, id, session);
    const { db, guests, credentials } = await guestStore();
    const current = await credentials.findOne(
      { weddingId: wedding._id, guestId: guest._id },
      { session },
    );
    if (!current) throw guestMissing();
    if (current.status === "REVOKED") return invitationDto(current);
    const now = new Date();
    const updated = await credentials.findOneAndUpdate(
      { _id: current._id, weddingId: wedding._id },
      {
        $set: { status: "REVOKED", revokedAt: now },
        $unset: { encryptedToken: "" },
      },
      { session, returnDocument: "after" },
    );
    if (!updated) throw guestMissing();
    await guests.updateOne(
      { _id: guest._id, weddingId: wedding._id },
      {
        $set: { invitationState: "REVOKED", updatedAt: now },
        $inc: { invitationGeneration: 1, revision: 1 },
      },
      { session },
    );
    await db.collection("email_deliveries").updateMany(
      { weddingId: wedding._id, guestId: guest._id, status: "PENDING" },
      {
        $set: { status: "SKIPPED", failureCode: "INVITATION_REVOKED" },
        $unset: { encryptedPayload: "" },
      },
      { session },
    );
    return invitationDto(updated);
  });
}
export async function invitationLink(
  wedding: WeddingRecord,
  row: GuestRow,
  session?: ClientSession,
) {
  const credential = await currentCredential(wedding, row, session);
  if (
    !credential?.encryptedToken ||
    !(await eligibleGuestEvents(wedding._id, row.invitedEventIds, session))
      .length
  )
    throw guestMissing();
  const raw = decryptRecoveryToken(
    credential.encryptedToken,
    keyForGuest(),
    aad(credential),
  );
  const url = new URL("/invite", authConfig().origin);
  url.hash = new URLSearchParams({ token: raw }).toString();
  return {
    url: url.toString(),
    expiresAt: credential.expiresAt?.toISOString(),
    generation: credential.generation,
  };
}

function view(
  wedding: WeddingRecord,
  guest: GuestRow,
  events: PlanningRow[],
  issued: boolean,
): GuestInvitationView {
  const rsvpDeadlineAt = wedding.settings?.rsvpDeadlineAt;
  if (!wedding.couple) throw guestMissing();
  return {
    recipientName: guest.name,
    weddingTitle: wedding.title,
    weddingDate: wedding.weddingDate ?? undefined,
    couple: {
      partnerOneName: wedding.couple.partnerOneName,
      partnerTwoName: wedding.couple.partnerTwoName,
    },
    timezone: wedding.timezone,
    events: events.map((event) => publicEvent(event, wedding.timezone)),
    livestreams: [],
    invitationMessage: guest.invitationMessage,
    rsvp: publicRsvp(guest, issued),
    maxAdditionalGuests: guest.maxAdditionalGuests,
    rsvpDeadlineAt: rsvpDeadlineAt?.toISOString(),
    canRespond: issued && (!rsvpDeadlineAt || rsvpDeadlineAt > new Date()),
    remindersOptedOut: Boolean(guest.remindersOptedOutAt),
  };
}
export async function previewInvitation(
  wedding: WeddingRecord,
  id: string,
  session?: ClientSession,
) {
  const guest = await findGuest(wedding._id, id, session);
  return view(
    wedding,
    guest,
    await eligibleGuestEvents(wedding._id, guest.invitedEventIds, session),
    Boolean(await currentCredential(wedding, guest, session)),
  );
}

async function context(digest: string, session?: ClientSession) {
  const { guests, credentials } = await guestStore();
  const credential = await credentials.findOne(
    { tokenDigest: digest, status: "ISSUED", ...activeExpiry(new Date()) },
    { session },
  );
  if (!credential) throw guestMissing();
  const { weddings } = await weddingStore();
  const wedding = await weddings
    .findOne({
      _id: credential.weddingId,
      lifecycle: "ACTIVE",
      credentialVersion: credential.credentialVersion,
    })
    .session(session ?? null)
    .lean();
  if (!wedding || !withinWeddingRetention(wedding)) throw guestMissing();
  const guest = await guests.findOne(
    {
      _id: credential.guestId,
      weddingId: wedding._id,
      invitationGeneration: credential.generation,
      invitationState: "ISSUED",
    },
    { session },
  );
  if (!guest) throw guestMissing();
  const events = await eligibleGuestEvents(
    wedding._id,
    guest.invitedEventIds,
    session,
  );
  if (!events.length) throw guestMissing();
  return { wedding, guest, events };
}
async function checkedDigest(raw: string, action: string) {
  if (!guestToken.safeParse(raw).success) throw guestMissing();
  const digest = tokenDigest(raw);
  await consume(action, "global", 1800);
  await consume(action, digest, 45);
  return digest;
}
export function invitationWebsiteContext(raw: string) {
  return checkedDigest(raw, "guest-invite-read").then((digest) =>
    context(digest),
  );
}
export async function publicInvitation(raw: string) {
  const { wedding, guest, events } = await invitationWebsiteContext(raw);
  const [website, livestreams] = await Promise.all([
    invitationWebsiteLink(wedding),
    visibleStreams(wedding._id, events, false),
  ]);
  return { ...view(wedding, guest, events, true), website, livestreams };
}
function rsvpFields(row: GuestRow, input: OrganizerResponse, actor?: string) {
  if (
    (input.status !== "ACCEPTED" && input.additionalGuests !== 0) ||
    input.additionalGuests > row.maxAdditionalGuests
  )
    throw invalidPlanning(
      "Choose a companion count within the invitation allowance.",
    );
  if (
    row.rsvp.status === input.status &&
    row.rsvp.additionalGuests === input.additionalGuests &&
    row.rsvp.message === input.message
  )
    return null;
  checkGuestRevision(row, input.expectedRevision);
  const now = new Date();
  return {
    status: input.status,
    additionalGuests: input.additionalGuests,
    ...(input.message ? { message: input.message } : {}),
    respondedAt: now,
    source: actor ? ("ORGANIZER" as const) : ("GUEST" as const),
    ...(actor ? { updatedByUserId: planningId(actor) } : {}),
  };
}
async function updateGuestPolicy(
  raw: string,
  action: (
    ctx: Awaited<ReturnType<typeof context>>,
    session: ClientSession,
  ) => Promise<unknown>,
) {
  const digest = await checkedDigest(raw, "guest-invite-write");
  const { connection, weddings } = await weddingStore();
  return connection.transaction(async (session) => {
    const access = await context(digest, session);
    const result = await weddings.updateOne(
      {
        _id: access.wedding._id,
        lifecycle: "ACTIVE",
        credentialVersion: access.wedding.credentialVersion,
        accessVersion: access.wedding.accessVersion,
      },
      { $inc: { membershipVersion: 1 } },
      { session },
    );
    if (!result.matchedCount) throw guestMissing();
    return action(access, session);
  });
}
export async function respondGuest(raw: string, input: OrganizerResponse) {
  if (input.status === "PENDING")
    throw invalidPlanning("Choose accept or decline.");
  return updateGuestPolicy(raw, async ({ wedding, guest }, session) => {
    const fields = rsvpFields(guest, input);
    if (!fields) return publicRsvp(guest);
    const now = new Date();
    const deadline = wedding.settings?.rsvpDeadlineAt;
    if (deadline && deadline <= now)
      throw planningConflict(
        "RSVP_CLOSED",
        "The response deadline has passed.",
      );
    const updated = await (
      await guestStore()
    ).guests.findOneAndUpdate(
      {
        _id: guest._id,
        weddingId: wedding._id,
        revision: guest.revision,
        invitationGeneration: guest.invitationGeneration,
        invitationState: "ISSUED",
      },
      { $set: { rsvp: fields, updatedAt: now }, $inc: { revision: 1 } },
      { session, returnDocument: "after" },
    );
    if (!updated) throw guestMissing();
    return publicRsvp(updated);
  });
}
export function optOutGuest(raw: string) {
  return updateGuestPolicy(raw, async ({ wedding, guest }, session) => {
    if (!guest.remindersOptedOutAt)
      await (
        await guestStore()
      ).guests.updateOne(
        { _id: guest._id, weddingId: wedding._id },
        {
          $set: { remindersOptedOutAt: new Date(), updatedAt: new Date() },
          $inc: { revision: 1 },
        },
        { session },
      );
  });
}
export function overrideGuest(
  identity: SessionIdentity,
  id: string,
  input: OrganizerResponse,
) {
  return organizerMutation(identity, false, async ({ wedding }, session) => {
    const guest = await findGuest(wedding._id, id, session);
    const rsvp = rsvpFields(guest, input, identity.userId);
    if (!rsvp) return { row: guest, wedding };
    const row = await (
      await guestStore()
    ).guests.findOneAndUpdate(
      { _id: guest._id, weddingId: wedding._id, revision: guest.revision },
      { $set: { rsvp, updatedAt: new Date() }, $inc: { revision: 1 } },
      { session, returnDocument: "after" },
    );
    if (!row) throw guestMissing();
    return { row, wedding };
  }).then(({ row, wedding }) => currentGuestDto(row, wedding));
}
