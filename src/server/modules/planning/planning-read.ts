import "server-only";
import type { mongo } from "mongoose";
import { AuthError } from "@/server/auth/auth-errors";
import { requireWeddingAccess } from "@/server/modules/weddings/wedding-access";
import type {
  ExpenseSummary,
  PlanningDTO,
  PlanningKind,
  CalendarItem,
} from "@/shared/contracts/planning";
import { localCalendarDate } from "@/shared/contracts/wedding-date";
import type { Page } from "@/shared/contracts/organizers";
import {
  planningId,
  planningRow,
  planningStore,
  type PlanningRow,
} from "./planning-store";

type Access = Awaited<ReturnType<typeof requireWeddingAccess>>;
export type PlanningFilters = Record<
  string,
  string | number | boolean | undefined
>;
export function invalidPlanning(message: string) {
  return new AuthError(422, "VALIDATION_ERROR", message);
}
export function planningConflict(code: string, message: string) {
  return new AuthError(409, code, message);
}
const fields: Record<PlanningKind, string[]> = {
  events: [
    "name",
    "description",
    "status",
    "visibility",
    "localStartDate",
    "localEndDate",
    "startsAt",
    "endsAt",
    "location",
    "dressCode",
    "coverAssetId",
    "coordinatorMembershipId",
  ],
  tasks: [
    "title",
    "description",
    "eventId",
    "assignedMembershipId",
    "priority",
    "status",
    "dueDate",
    "completedAt",
    "checklistTemplateKey",
  ],
  vendors: [
    "businessName",
    "category",
    "contactPerson",
    "phone",
    "email",
    "location",
    "websiteUrl",
    "socialUrl",
    "eventIds",
    "agreedCostInPaise",
    "status",
    "notes",
    "googlePlaceId",
    "currency",
    "source",
  ],
  expenses: [
    "title",
    "amountInPaise",
    "category",
    "expenseDate",
    "eventId",
    "vendorId",
    "paidByMembershipId",
    "paidByLabel",
    "paymentMethod",
    "notes",
    "receiptAssetId",
    "currency",
    "eventLabelSnapshot",
    "vendorLabelSnapshot",
  ],
};

export function planningDto<K extends PlanningKind>(
  kind: K,
  row: PlanningRow,
  timezone: string,
): PlanningDTO[K] {
  const dto: Record<string, unknown> = {
    id: row._id.toString(),
    revision: row.revision ?? 0,
    createdAt: (row.createdAt ?? row._id.getTimestamp()).toISOString(),
    updatedAt: (
      row.updatedAt ??
      row.createdAt ??
      row._id.getTimestamp()
    ).toISOString(),
  };
  for (const field of fields[kind]) {
    const value: unknown = row[field as keyof PlanningRow];
    if (value !== undefined) {
      dto[field] =
        value instanceof Date
          ? value.toISOString()
          : Array.isArray(value)
            ? value.map(String)
            : /Id$/.test(field)
              ? String(value)
              : value;
    }
  }
  if (kind === "tasks")
    dto.overdue = Boolean(
      row.dueDate &&
      row.status !== "COMPLETED" &&
      row.dueDate < localCalendarDate(new Date(), timezone),
    );
  return dto as PlanningDTO[K];
}

function filterFor(kind: PlanningKind, access: Access, query: PlanningFilters) {
  const { wedding, membership } = access;
  const filter: mongo.Filter<PlanningRow> = { weddingId: wedding._id };
  if (
    typeof query.from === "string" &&
    typeof query.to === "string" &&
    query.from > query.to
  )
    throw invalidPlanning("The end date must be on or after the start date.");
  for (const key of [
    "status",
    "visibility",
    "priority",
    "category",
    "paymentMethod",
  ])
    if (typeof query[key] === "string") filter[key] = query[key];
  if (typeof query.eventId === "string")
    filter[kind === "vendors" ? "eventIds" : "eventId"] = planningId(
      query.eventId,
    );
  if (typeof query.vendorId === "string")
    filter.vendorId = planningId(query.vendorId);
  if (
    query.mine &&
    query.assignedMembershipId &&
    query.assignedMembershipId !== membership.id
  )
    throw invalidPlanning(
      "Choose either your tasks or the selected organizer.",
    );
  if (query.mine) filter.assignedMembershipId = planningId(membership.id);
  else if (typeof query.assignedMembershipId === "string")
    filter.assignedMembershipId = planningId(query.assignedMembershipId);
  const and: mongo.Filter<PlanningRow>[] = [];
  if (query.overdue !== undefined) {
    const overdue: mongo.Filter<PlanningRow> = {
      status: { $in: ["PENDING", "IN_PROGRESS"] },
      dueDate: { $lt: localCalendarDate(new Date(), wedding.timezone) },
    };
    and.push(query.overdue ? overdue : { $nor: [overdue] });
  }
  if (kind === "events") {
    if (typeof query.to === "string")
      filter.localStartDate = { $lte: query.to };
    if (typeof query.from === "string")
      and.push({
        $or: [
          { localEndDate: { $gte: query.from } },
          {
            localEndDate: { $exists: false },
            localStartDate: {
              ...((filter.localStartDate as object) ?? {}),
              $gte: query.from,
            },
          },
        ],
      });
  } else if (kind === "expenses" && (query.from || query.to)) {
    filter.expenseDate = {
      ...(typeof query.from === "string" ? { $gte: query.from } : {}),
      ...(typeof query.to === "string" ? { $lte: query.to } : {}),
    };
  }
  if (typeof query.q === "string") {
    const search = new RegExp(
      query.q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
      "i",
    );
    const title =
      kind === "events"
        ? "name"
        : kind === "vendors"
          ? "businessName"
          : "title";
    and.push({
      $or: [
        { [title]: search },
        {
          [kind === "events" || kind === "tasks" ? "description" : "notes"]:
            search,
        },
      ],
    });
  }
  if (and.length) filter.$and = and;
  return filter;
}

const sort: Record<PlanningKind, mongo.Sort> = {
  events: { localStartDate: 1, startsAt: 1, _id: 1 },
  tasks: { dueDate: 1, _id: 1 },
  expenses: { expenseDate: -1, _id: -1 },
  vendors: { businessName: 1, _id: 1 },
};
export async function planningReport<
  K extends "expenses" | "vendors" | "events",
>(kind: K, userId: string, query: PlanningFilters) {
  const access = await requireWeddingAccess(userId);
  const rows = (await planningStore()).collection<PlanningRow>(kind);
  const result = await rows
    .find(filterFor(kind, access, query))
    .sort(sort[kind])
    .limit(10_001)
    .toArray();
  if (result.length > 10_000)
    throw invalidPlanning("Narrow the report filters and try again.");
  return {
    title: access.wedding.title,
    timezone: access.wedding.timezone,
    data: result.map((row) => planningDto(kind, row, access.wedding.timezone)),
  };
}
export async function listPlanning<K extends PlanningKind>(
  kind: K,
  userId: string,
  query: PlanningFilters,
): Promise<Page<PlanningDTO[K]>> {
  const access = await requireWeddingAccess(userId);
  const rows = (await planningStore()).collection<PlanningRow>(kind);
  const filter = filterFor(kind, access, query);
  const page = Number(query.page ?? 1);
  const limit = Number(query.limit ?? 20);
  const dateKey =
    kind === "events" ? "localStartDate" : kind === "tasks" ? "dueDate" : null;
  const listing = dateKey
    ? rows
        .aggregate<PlanningRow>([
          { $match: filter },
          {
            $addFields: {
              undated: { $cond: [{ $ifNull: ["$" + dateKey, false] }, 0, 1] },
            },
          },
          { $sort: { undated: 1, ...(sort[kind] as Record<string, 1 | -1>) } },
          { $skip: (page - 1) * limit },
          { $limit: limit },
        ])
        .toArray()
    : rows
        .find(filter)
        .sort(sort[kind])
        .skip((page - 1) * limit)
        .limit(limit)
        .toArray();
  const [results, total] = await Promise.all([
    listing,
    rows.countDocuments(filter),
  ]);
  return {
    data: results.map((row) => planningDto(kind, row, access.wedding.timezone)),
    meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
  };
}

export async function getPlanning<K extends PlanningKind>(
  kind: K,
  userId: string,
  id: string,
) {
  const { wedding } = await requireWeddingAccess(userId);
  const row = await planningRow(await planningStore(), kind, wedding._id, id);
  return planningDto(kind, row, wedding.timezone);
}

export async function expenseSummary(
  userId: string,
  query: PlanningFilters,
): Promise<ExpenseSummary> {
  const access = await requireWeddingAccess(userId);
  const records = await (
    await planningStore()
  )
    .collection<PlanningRow>("expenses")
    .find(filterFor("expenses", access, query), {
      projection: {
        amountInPaise: 1,
        category: 1,
        eventId: 1,
        vendorId: 1,
        eventLabelSnapshot: 1,
        vendorLabelSnapshot: 1,
      },
    })
    .sort({ expenseDate: -1, _id: -1 })
    .toArray();
  const categoryTotals = new Map<string, number>();
  const eventTotals = new Map<string, ExpenseSummary["byEvent"][number]>();
  const vendorTotals = new Map<string, ExpenseSummary["byVendor"][number]>();
  let totalInPaise = 0;
  for (const record of records) {
    const amount = record.amountInPaise ?? 0;
    totalInPaise += amount;
    if (!Number.isSafeInteger(totalInPaise))
      throw planningConflict("AMOUNT_LIMIT", "The expense total is too large.");
    const category = record.category ?? "Other";
    categoryTotals.set(category, (categoryTotals.get(category) ?? 0) + amount);
    const eventId = record.eventId?.toString();
    const vendorId = record.vendorId?.toString();
    const eventLabel = record.eventLabelSnapshot ?? "No event";
    const vendorLabel = record.vendorLabelSnapshot ?? "No vendor";
    const eventKey = eventId ?? "historical:" + eventLabel;
    const vendorKey = vendorId ?? "historical:" + vendorLabel;
    eventTotals.set(eventKey, {
      eventId,
      label: eventTotals.get(eventKey)?.label ?? eventLabel,
      amountInPaise: (eventTotals.get(eventKey)?.amountInPaise ?? 0) + amount,
    });
    vendorTotals.set(vendorKey, {
      vendorId,
      label: vendorTotals.get(vendorKey)?.label ?? vendorLabel,
      amountInPaise: (vendorTotals.get(vendorKey)?.amountInPaise ?? 0) + amount,
    });
  }
  return {
    currency: "INR",
    totalInPaise,
    byCategory: Array.from(categoryTotals, ([category, amountInPaise]) => ({
      category,
      amountInPaise,
    })),
    byEvent: [...eventTotals.values()],
    byVendor: [...vendorTotals.values()],
  };
}

export async function readCalendar(userId: string, from: string, to: string) {
  const access = await requireWeddingAccess(userId);
  const db = await planningStore();
  const [events, tasks] = await Promise.all([
    db
      .collection<PlanningRow>("events")
      .find(filterFor("events", access, { from, to }))
      .toArray(),
    db
      .collection<PlanningRow>("tasks")
      .find({
        weddingId: access.wedding._id,
        dueDate: { $gte: from, $lte: to },
      })
      .toArray(),
  ]);
  const items: CalendarItem[] = [
    ...events.map((e): CalendarItem => ({
      kind: "EVENT",
      id: e._id.toString(),
      title: e.name!,
      localStartDate: e.localStartDate!,
      localEndDate: e.localEndDate,
      startsAt: e.startsAt?.toISOString(),
      endsAt: e.endsAt?.toISOString(),
      status: e.status!,
    })),
    ...tasks.map((t): CalendarItem => ({
      kind: "TASK",
      id: t._id.toString(),
      title: t.title!,
      localStartDate: t.dueDate!,
      status: t.status!,
    })),
  ];
  items.sort(
    (a, b) =>
      a.localStartDate.localeCompare(b.localStartDate) ||
      (a.startsAt ?? "").localeCompare(b.startsAt ?? "") ||
      a.kind.localeCompare(b.kind) ||
      a.id.localeCompare(b.id),
  );
  return { items, timezone: access.wedding.timezone };
}
