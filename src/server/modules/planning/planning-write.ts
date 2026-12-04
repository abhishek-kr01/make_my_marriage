import "server-only";
import { Types, type ClientSession, type mongo } from "mongoose";
import type { SessionIdentity } from "@/server/auth/auth-tokens";
import { organizerMutation } from "@/server/modules/organizers/organizer-members";
import {
  weddingStore,
  type WeddingRecord,
} from "@/server/modules/weddings/wedding-store";
import { checklistTemplates } from "@/shared/contracts/checklists";
import {
  expenseCategories,
  vendorCategories,
  type PlanningKind,
} from "@/shared/contracts/planning";
import { localCalendarDate } from "@/shared/contracts/wedding-date";
import {
  planningId,
  planningRow,
  planningStore,
  missingPlanning,
  type PlanningRow,
} from "./planning-store";
import {
  planningDto,
  invalidPlanning,
  planningConflict,
} from "./planning-read";

const idFields = new Set([
  "eventId",
  "vendorId",
  "assignedMembershipId",
  "paidByMembershipId",
  "receiptAssetId",
  "coverAssetId",
  "coordinatorMembershipId",
]);
const dateFields = new Set(["startsAt", "endsAt"]);
const defaults = {
  events: { status: "DRAFT", visibility: "ORGANIZERS_ONLY" },
  tasks: { status: "PENDING", priority: "MEDIUM" },
  vendors: {
    status: "SHORTLISTED",
    eventIds: [],
    currency: "INR",
    source: "MANUAL",
  },
  expenses: { currency: "INR" },
};
const limits = {
  events: ["maxEvents", 30],
  tasks: ["maxTasks", 500],
  vendors: ["maxVendors", 100],
  expenses: ["maxExpenses", 1000],
} as const;

async function capacity(
  db: mongo.Db,
  wedding: WeddingRecord,
  kind: PlanningKind,
  additions: number,
  session: ClientSession,
) {
  const [key, fallback] = limits[kind];
  const count = await db
    .collection(kind)
    .countDocuments({ weddingId: wedding._id }, { session });
  if (count + additions > (wedding.limits?.[key] ?? fallback))
    throw planningConflict(
      "LIMIT_REACHED",
      "This wedding has reached the limit for these records.",
    );
}

function applyFields(
  record: Record<string, unknown>,
  fields: Record<string, unknown>,
) {
  for (const [key, value] of Object.entries(fields)) {
    if (value === null) delete record[key];
    else if (typeof value === "string" && idFields.has(key))
      record[key] = planningId(value);
    else if (typeof value === "string" && dateFields.has(key))
      record[key] = new Date(value);
    else if (Array.isArray(value) && key === "eventIds")
      record[key] = [...new Set<string>(value)].map(planningId);
    else if (value !== undefined) record[key] = value;
  }
}

function validateEvent(row: PlanningRow, wedding: WeddingRecord) {
  if (row.status === "SCHEDULED" && !row.localStartDate)
    throw invalidPlanning("Scheduled events need a start date.");
  if (
    row.localEndDate &&
    (!row.localStartDate || row.localEndDate < row.localStartDate)
  )
    throw invalidPlanning(
      "The event end date must be on or after its start date.",
    );
  if (
    row.startsAt &&
    localCalendarDate(row.startsAt, wedding.timezone) !== row.localStartDate
  )
    throw invalidPlanning(
      "The start time must match the wedding’s local start date.",
    );
  if (
    row.endsAt &&
    localCalendarDate(row.endsAt, wedding.timezone) !==
      (row.localEndDate ?? row.localStartDate)
  )
    throw invalidPlanning(
      "The end time must match the wedding’s local end date.",
    );
  if (row.startsAt && row.endsAt && row.endsAt < row.startsAt)
    throw invalidPlanning(
      "The event end time must be on or after its start time.",
    );
}

function eligibleEvent(row: PlanningRow) {
  return (
    ["SCHEDULED", "COMPLETED"].includes(row.status ?? "") &&
    ["INVITED_GUESTS", "PUBLISHED_WEBSITE"].includes(row.visibility ?? "")
  );
}

async function checkGuestImpact(
  db: mongo.Db,
  original: PlanningRow,
  changed: PlanningRow | null,
  confirmed: boolean,
  session: ClientSession,
) {
  const guests = await db
    .collection<{ invitedEventIds: Types.ObjectId[] }>("guests")
    .find(
      {
        weddingId: original.weddingId,
        invitedEventIds: original._id,
        invitationState: "ISSUED",
      },
      { session, projection: { invitedEventIds: 1 } },
    )
    .toArray();
  if (!guests.length) return;
  if (!confirmed)
    throw planningConflict(
      "CONFIRM_GUEST_IMPACT",
      "This event is on issued invitations. Confirm the change before continuing.",
    );
  if (changed && eligibleEvent(changed)) return;
  const otherIds = [
    ...new Set(
      guests
        .flatMap((guest) => guest.invitedEventIds.map(String))
        .filter((id) => id !== original._id.toString()),
    ),
  ];
  const others = await db
    .collection<PlanningRow>("events")
    .find(
      {
        weddingId: original.weddingId,
        _id: { $in: otherIds.map(planningId) },
        status: { $in: ["SCHEDULED", "COMPLETED"] },
        visibility: { $in: ["INVITED_GUESTS", "PUBLISHED_WEBSITE"] },
      },
      { session, projection: { _id: 1 } },
    )
    .toArray();
  const eligible = new Set(others.map((row) => row._id.toString()));
  if (
    guests.some(
      (guest) =>
        !guest.invitedEventIds.some((id) => eligible.has(id.toString())),
    )
  ) {
    throw planningConflict(
      "INVITATION_DEPENDENCY",
      "Resolve invitations that depend on this event before removing guest access.",
    );
  }
}

export async function writePlanning<K extends PlanningKind>(
  kind: K,
  identity: SessionIdentity,
  fields: Record<string, unknown>,
  id?: string,
) {
  const db = await planningStore();
  return organizerMutation(identity, false, async ({ wedding }, session) => {
    const rows = db.collection<PlanningRow>(kind);
    const { expectedRevision, confirmGuestImpact, ...patch } = fields;
    const original = id
      ? await planningRow(db, kind, wedding._id, id, session)
      : null;
    if (original && (original.revision ?? 0) !== expectedRevision)
      throw revisionConflict(original);
    if (!original) await capacity(db, wedding, kind, 1, session);
    const now = new Date();
    const next = {
      ...(original ?? {
        ...defaults[kind],
        _id: new Types.ObjectId(),
        weddingId: wedding._id,
        createdByUserId: planningId(identity.userId),
        createdAt: now,
      }),
      revision: original ? (original.revision ?? 0) + 1 : 0,
      updatedAt: now,
    } as PlanningRow;
    applyFields(next, patch);

    const { memberships, weddings } = await weddingStore();
    for (const key of [
      "coordinatorMembershipId",
      "assignedMembershipId",
      "paidByMembershipId",
    ] as const) {
      if (
        typeof patch[key] === "string" &&
        !(await memberships
          .exists({
            _id: planningId(patch[key]),
            weddingId: wedding._id,
            status: "ACTIVE",
            accessHeldAt: { $exists: false },
          })
          .session(session))
      )
        throw missingPlanning();
    }
    const event =
      typeof patch.eventId === "string"
        ? await planningRow(db, "events", wedding._id, patch.eventId, session)
        : null;
    if (Array.isArray(patch.eventIds)) {
      const count = await db
        .collection("events")
        .countDocuments(
          { weddingId: wedding._id, _id: { $in: next.eventIds ?? [] } },
          { session },
        );
      if (count !== next.eventIds?.length) throw missingPlanning();
    }
    for (const [key, purpose] of [
      ["coverAssetId", "EVENT_COVER"],
      ["receiptAssetId", "RECEIPT"],
    ] as const) {
      if (
        typeof patch[key] === "string" &&
        !(await db.collection("media_assets").findOne(
          {
            _id: planningId(patch[key]),
            weddingId: wedding._id,
            ownerType: "WEDDING",
            purpose,
            status: "AVAILABLE",
            "variants.original.contentType": {
              $in: ["image/jpeg", "image/png", "image/webp"],
            },
          },
          { session, projection: { _id: 1 } },
        ))
      )
        throw missingPlanning();
    }

    if (kind === "events") {
      validateEvent(next, wedding);
      if (
        original &&
        Object.keys(patch).some((key) =>
          [
            "name",
            "status",
            "visibility",
            "localStartDate",
            "localEndDate",
            "startsAt",
            "endsAt",
            "location",
          ].includes(key),
        )
      ) {
        await checkGuestImpact(
          db,
          original,
          next,
          confirmGuestImpact === true,
          session,
        );
        await weddings.updateOne(
          { _id: wedding._id },
          { $inc: { accessVersion: 1 } },
          { session },
        );
      }
    } else if (kind === "tasks") {
      if (next.status === "COMPLETED")
        next.completedAt = original?.completedAt ?? now;
      else delete next.completedAt;
    } else {
      if (typeof patch.category === "string") {
        const categories =
          kind === "expenses"
            ? [
                ...expenseCategories,
                ...(wedding.settings?.customExpenseCategories ?? []),
              ]
            : [
                ...vendorCategories,
                ...(wedding.settings?.customVendorCategories ?? []),
              ];
        const category = categories.find(
          (value) =>
            value.toLowerCase() === patch.category!.toString().toLowerCase(),
        );
        if (
          !category &&
          !(await rows.findOne(
            { weddingId: wedding._id, category: patch.category },
            { session, projection: { _id: 1 } },
          ))
        )
          throw invalidPlanning("Choose a valid category.");
        next.category = category ?? patch.category;
      }
      if (
        kind === "vendors" &&
        !original &&
        typeof patch.googlePlaceId === "string"
      ) {
        if (
          !process.env.GOOGLE_PLACES_API_KEY?.trim() ||
          !/^[A-Za-z\d_-]{1,255}$/.test(patch.googlePlaceId)
        )
          throw invalidPlanning(
            "Choose a valid Google Place reference or save a manual vendor.",
          );
        Object.assign(next, { source: "GOOGLE_PLACES" });
      }
      if (kind === "expenses") {
        if (event) next.eventLabelSnapshot = event.name;
        if (typeof patch.vendorId === "string") {
          const vendor = await planningRow(
            db,
            "vendors",
            wedding._id,
            patch.vendorId,
            session,
          );
          next.vendorLabelSnapshot = vendor.businessName;
        }
        if (
          next.receiptAssetId &&
          (await rows.findOne(
            {
              weddingId: wedding._id,
              receiptAssetId: next.receiptAssetId,
              _id: { $ne: next._id },
            },
            { session, projection: { _id: 1 } },
          ))
        ) {
          throw planningConflict(
            "RECEIPT_ATTACHED",
            "This receipt is already attached to an expense.",
          );
        }
        if (!original || original.amountInPaise !== next.amountInPaise) {
          const existing = await rows
            .aggregate<{ total: number }>(
              [
                { $match: { weddingId: wedding._id, _id: { $ne: next._id } } },
                { $group: { _id: null, total: { $sum: "$amountInPaise" } } },
              ],
              { session },
            )
            .next();
          if (
            !Number.isSafeInteger((existing?.total ?? 0) + next.amountInPaise!)
          )
            throw invalidPlanning(
              "The total actual spending would exceed the supported amount.",
            );
        }
      }
    }
    if (original)
      await rows.replaceOne(
        { _id: original._id, weddingId: wedding._id },
        next,
        { session },
      );
    else await rows.insertOne(next, { session });
    return planningDto(kind, next, wedding.timezone);
  });
}

function revisionConflict(row: PlanningRow) {
  return planningConflict(
    "REVISION_CONFLICT",
    "This record changed while you were editing it. Reload the latest version and try again. Current revision " +
      (row.revision ?? 0) +
      ".",
  );
}

async function dependencies(
  db: mongo.Db,
  event: PlanningRow,
  session?: ClientSession,
) {
  const { weddingId, _id } = event;
  const eventRef = { weddingId, eventId: _id };
  const tasks = await db
    .collection("tasks")
    .countDocuments(eventRef, { session });
  const expenses = await db
    .collection("expenses")
    .countDocuments(eventRef, { session });
  const vendors = await db
    .collection("vendors")
    .countDocuments({ weddingId, eventIds: _id }, { session });
  const guests = await db
    .collection("guests")
    .countDocuments({ weddingId, invitedEventIds: _id }, { session });
  const albums = await db
    .collection("albums")
    .countDocuments(eventRef, { session });
  const livestreams = await db
    .collection("livestreams")
    .countDocuments(eventRef, { session });
  return { tasks, expenses, vendors, guests, albums, livestreams };
}

export async function eventDependencies(weddingId: Types.ObjectId, id: string) {
  const db = await planningStore();
  return dependencies(db, await planningRow(db, "events", weddingId, id));
}

export async function deletePlanning(
  kind: PlanningKind,
  identity: SessionIdentity,
  id: string,
  expectedRevision: number,
  detach?: boolean,
) {
  const db = await planningStore();
  return organizerMutation(identity, false, async ({ wedding }, session) => {
    const row = await planningRow(db, kind, wedding._id, id, session);
    if ((row.revision ?? 0) !== expectedRevision) throw revisionConflict(row);
    const weddingId = wedding._id;
    const options = { session };
    const change = {
      $inc: { revision: 1 },
      $currentDate: { updatedAt: true as const },
    };
    if (kind === "events") {
      const links = await dependencies(db, row, session);
      if (Object.values(links).some(Boolean) && !detach)
        throw planningConflict(
          "EVENT_DEPENDENCIES",
          "Confirm that linked records should be detached before deleting this event.",
        );
      if (links.albums)
        throw planningConflict(
          "EVENT_DEPENDENCIES",
          "Resolve the linked album before deleting this event.",
        );
      await checkGuestImpact(db, row, null, Boolean(detach), session);
      if (links.livestreams)
        await db
          .collection("livestreams")
          .deleteOne({ weddingId, eventId: row._id }, options);
      await db
        .collection("tasks")
        .updateMany(
          { weddingId, eventId: row._id },
          { ...change, $unset: { eventId: "" } },
          options,
        );
      await db
        .collection("expenses")
        .updateMany(
          { weddingId, eventId: row._id },
          { ...change, $unset: { eventId: "" } },
          options,
        );
      await db
        .collection<PlanningRow>("vendors")
        .updateMany(
          { weddingId, eventIds: row._id },
          { ...change, $pull: { eventIds: row._id } },
          options,
        );
      await db
        .collection<{
          weddingId: Types.ObjectId;
          invitedEventIds: Types.ObjectId[];
          revision: number;
          updatedAt: Date;
        }>("guests")
        .updateMany(
          { weddingId, invitedEventIds: row._id },
          { ...change, $pull: { invitedEventIds: row._id } },
          options,
        );
      const { weddings } = await weddingStore();
      await weddings.updateOne(
        { _id: weddingId },
        { $inc: { accessVersion: 1 } },
        options,
      );
    }
    if (kind === "vendors")
      await db
        .collection("expenses")
        .updateMany(
          { weddingId, vendorId: row._id },
          { ...change, $unset: { vendorId: "" } },
          options,
        );
    await db.collection(kind).deleteOne({ weddingId, _id: row._id }, options);
  });
}

export async function applyChecklist(
  identity: SessionIdentity,
  templateKey: string,
  itemKeys: string[],
  eventId?: string,
) {
  const template = checklistTemplates.find(
    (entry) => entry.key === templateKey,
  );
  if (!template) throw missingPlanning();
  const selected = template.items.filter((item) => itemKeys.includes(item.key));
  if (selected.length !== new Set(itemKeys).size)
    throw invalidPlanning("Choose items from this checklist template.");
  const db = await planningStore();
  return organizerMutation(identity, false, async ({ wedding }, session) => {
    if (eventId) await planningRow(db, "events", wedding._id, eventId, session);
    const tasks = db.collection<PlanningRow>("tasks");
    const keyFor = (itemKey: string) =>
      [template.key, itemKey, eventId ?? "no-event"].join("/");
    const keys = selected.map((item) => keyFor(item.key));
    const existing = await tasks
      .find(
        { weddingId: wedding._id, checklistDedupKey: { $in: keys } },
        { session },
      )
      .toArray();
    const have = new Set(existing.map((row) => row.checklistDedupKey));
    const missing = selected.filter((item) => !have.has(keyFor(item.key)));
    if (missing.length)
      await capacity(db, wedding, "tasks", missing.length, session);
    const now = new Date();
    const rows = missing.map((item) => ({
      _id: new Types.ObjectId(),
      weddingId: wedding._id,
      createdByUserId: planningId(identity.userId),
      createdAt: now,
      updatedAt: now,
      revision: 0,
      title: item.title,
      priority: item.priority,
      status: "PENDING",
      checklistTemplateKey: template.key,
      checklistItemKey: item.key,
      checklistDedupKey: keyFor(item.key),
      ...(eventId ? { eventId: planningId(eventId) } : {}),
    }));
    if (rows.length) await tasks.insertMany(rows, { session });
    return {
      created: rows.map((row) => planningDto("tasks", row, wedding.timezone)),
      existing: existing.map((row) =>
        planningDto("tasks", row, wedding.timezone),
      ),
    };
  });
}
