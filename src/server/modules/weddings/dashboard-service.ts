import "server-only";
import type { Types } from "mongoose";
import type { DashboardDTO } from "@/shared/contracts/dashboard";
import { localCalendarDate } from "@/shared/contracts/wedding-date";
import { weddingStore, type WeddingRecord } from "./wedding-store";

type EventRow = {
  _id: Types.ObjectId;
  name: string;
  localStartDate: string;
  startsAt?: Date;
};
type TaskRow = { _id: Types.ObjectId; title: string; dueDate?: string };
type ExpenseRow = {
  _id: Types.ObjectId;
  title: string;
  amountInPaise: number;
  expenseDate: string;
};

export async function dashboardOverview(
  wedding: WeddingRecord,
): Promise<DashboardDTO> {
  const { connection } = await weddingStore();
  const db = connection.db!;
  const scope = { weddingId: wedding._id };
  const now = new Date();
  const today = localCalendarDate(now, wedding.timezone);
  const events = db.collection<EventRow>("events");
  const tasks = db.collection<TaskRow>("tasks");
  const expenses = db.collection<ExpenseRow>("expenses");
  const guests = db.collection("guests");
  const vendors = db.collection("vendors");
  const upcoming = {
    ...scope,
    status: "SCHEDULED",
    $or: [
      { endsAt: { $gte: now } },
      { endsAt: { $exists: false }, localEndDate: { $gte: today } },
      { endsAt: { $exists: false }, startsAt: { $gte: now } },
      {
        startsAt: { $exists: false },
        endsAt: { $exists: false },
        $or: [
          { localEndDate: { $gte: today } },
          { localEndDate: { $exists: false }, localStartDate: { $gte: today } },
        ],
      },
    ],
  };
  const overdue = {
    ...scope,
    status: { $in: ["PENDING", "IN_PROGRESS"] },
    dueDate: { $lt: today },
  };

  const [
    eventCount,
    upcomingCount,
    eventPreview,
    taskCounts,
    overdueCount,
    taskPreview,
    expenseTotals,
    expensePreview,
    guestCount,
    responses,
    vendorCount,
    confirmedVendors,
  ] = await Promise.all([
    events.countDocuments(scope),
    events.countDocuments(upcoming),
    events
      .find(upcoming, {
        projection: { name: 1, localStartDate: 1, startsAt: 1 },
      })
      .sort({ localStartDate: 1, startsAt: 1, _id: 1 })
      .limit(5)
      .toArray(),
    tasks
      .aggregate<{ _id: string; count: number }>([
        { $match: scope },
        { $group: { _id: "$status", count: { $sum: 1 } } },
      ])
      .toArray(),
    tasks.countDocuments(overdue),
    tasks
      .find(overdue, { projection: { title: 1, dueDate: 1 } })
      .sort({ dueDate: 1, _id: 1 })
      .limit(5)
      .toArray(),
    expenses
      .aggregate<{ totalInPaise: number }>([
        { $match: scope },
        { $group: { _id: null, totalInPaise: { $sum: "$amountInPaise" } } },
      ])
      .next(),
    expenses
      .find(scope, {
        projection: { title: 1, amountInPaise: 1, expenseDate: 1 },
      })
      .sort({ expenseDate: -1, _id: -1 })
      .limit(5)
      .toArray(),
    guests.countDocuments(scope),
    guests
      .aggregate<{
        issued: number;
        accepted: number;
        declined: number;
        attendees: number;
      }>([
        { $match: { ...scope, invitationState: "ISSUED" } },
        {
          $lookup: {
            from: "guest_invitations",
            localField: "_id",
            foreignField: "guestId",
            let: { generation: "$invitationGeneration" },
            pipeline: [
              {
                $match: {
                  ...scope,
                  status: "ISSUED",
                  credentialVersion: wedding.credentialVersion,
                  $or: [
                    { expiresAt: { $exists: false } },
                    { expiresAt: { $gt: now } },
                  ],
                  $expr: { $eq: ["$generation", "$$generation"] },
                },
              },
              { $limit: 1 },
            ],
            as: "credential",
          },
        },
        { $match: { "credential.0": { $exists: true } } },
        {
          $lookup: {
            from: "events",
            localField: "invitedEventIds",
            foreignField: "_id",
            pipeline: [
              {
                $match: {
                  ...scope,
                  status: { $in: ["SCHEDULED", "COMPLETED"] },
                  visibility: { $in: ["INVITED_GUESTS", "PUBLISHED_WEBSITE"] },
                  localStartDate: { $type: "string" },
                },
              },
              { $limit: 1 },
            ],
            as: "eligibleEvents",
          },
        },
        { $match: { "eligibleEvents.0": { $exists: true } } },
        {
          $group: {
            _id: null,
            issued: { $sum: 1 },
            accepted: {
              $sum: { $cond: [{ $eq: ["$rsvp.status", "ACCEPTED"] }, 1, 0] },
            },
            declined: {
              $sum: { $cond: [{ $eq: ["$rsvp.status", "DECLINED"] }, 1, 0] },
            },
            attendees: {
              $sum: {
                $cond: [
                  { $eq: ["$rsvp.status", "ACCEPTED"] },
                  { $add: [1, { $ifNull: ["$rsvp.additionalGuests", 0] }] },
                  0,
                ],
              },
            },
          },
        },
      ])
      .next(),
    vendors.countDocuments(scope),
    vendors.countDocuments({ ...scope, status: "CONFIRMED" }),
  ]);

  const taskCount = (status: string) =>
    taskCounts.find((entry) => entry._id === status)?.count ?? 0;
  const completed = taskCount("COMPLETED");
  const total = taskCounts.reduce((sum, entry) => sum + entry.count, 0);
  const { issued, accepted, declined, attendees } = responses ?? {
    issued: 0,
    accepted: 0,
    declined: 0,
    attendees: 0,
  };

  return {
    wedding: {
      id: wedding._id.toString(),
      title: wedding.title,
      timezone: wedding.timezone,
      weddingDate: wedding.weddingDate ?? undefined,
      status: wedding.status,
    },
    events: { total: eventCount, upcoming: upcomingCount },
    tasks: {
      total,
      completed,
      pending: taskCount("PENDING"),
      inProgress: taskCount("IN_PROGRESS"),
      overdue: overdueCount,
      completionPercent: total ? (completed * 100) / total : null,
    },
    expenses: {
      totalInPaise: expenseTotals?.totalInPaise ?? 0,
      currency: "INR",
    },
    guests: {
      totalRecords: guestCount,
      issued,
      accepted,
      declined,
      pending: issued - accepted - declined,
      confirmedAttendees: attendees,
      responseRate: issued ? ((accepted + declined) * 100) / issued : null,
    },
    vendors: { total: vendorCount, confirmed: confirmedVendors },
    upcomingEvents: eventPreview.map((event) => ({
      id: event._id.toString(),
      name: event.name,
      localStartDate: event.localStartDate,
      startsAt: event.startsAt?.toISOString(),
    })),
    overdueTasks: taskPreview.flatMap((task) =>
      task.dueDate
        ? [
            {
              id: task._id.toString(),
              name: task.title,
              dueDate: task.dueDate,
            },
          ]
        : [],
    ),
    recentExpenses: expensePreview.map((expense) => ({
      id: expense._id.toString(),
      name: expense.title,
      amountInPaise: expense.amountInPaise,
      expenseDate: expense.expenseDate,
    })),
    asOf: now.toISOString(),
  };
}
