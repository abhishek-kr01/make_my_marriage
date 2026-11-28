import { z } from "zod";
import { locationInput, weddingDateInput } from "./wedding";

export const planningId = z
  .string()
  .regex(/^[a-fA-F0-9]{24}$/)
  .toLowerCase();
const text = (max: number) => z.string().trim().min(1).max(max);
const instant = z.iso.datetime({ offset: true });
const paise = z.number().int().min(0).max(Number.MAX_SAFE_INTEGER);
const webUrl = z
  .url({ protocol: /^https?$/ })
  .max(2048)
  .refine((value) => {
    const { username, password } = new URL(value);
    return !username && !password;
  });
export const eventStatuses = [
  "DRAFT",
  "SCHEDULED",
  "COMPLETED",
  "CANCELLED",
] as const;
export const eventVisibilities = [
  "ORGANIZERS_ONLY",
  "INVITED_GUESTS",
  "PUBLISHED_WEBSITE",
] as const;
export const taskStatuses = ["PENDING", "IN_PROGRESS", "COMPLETED"] as const;
export const priorities = ["LOW", "MEDIUM", "HIGH"] as const;
export const vendorStatuses = [
  "SHORTLISTED",
  "CONTACTED",
  "CONFIRMED",
  "COMPLETED",
  "CANCELLED",
] as const;
export const paymentMethods = [
  "CASH",
  "UPI",
  "CARD",
  "BANK_TRANSFER",
  "CHEQUE",
  "OTHER",
] as const;
export const expenseCategories = [
  "Venue",
  "Catering",
  "Decoration",
  "Photography",
  "Videography",
  "Clothing",
  "Jewelry",
  "Makeup",
  "Invitations",
  "Entertainment",
  "Rituals and ceremonies",
  "Gifts",
  "Transportation",
  "Accommodation",
  "Miscellaneous",
] as const;
export const vendorCategories = [
  "Photography",
  "Videography",
  "Catering",
  "Decoration",
  "Wedding venues",
  "Makeup and styling",
  "Mehendi",
  "Entertainment",
  "Florists",
  "Wedding invitations",
  "Ceremony services",
  "Clothing and jewelry",
  "Other services",
] as const;

const event = z.strictObject({
  name: text(120),
  description: text(2000).optional(),
  status: z.enum(eventStatuses).optional(),
  visibility: z.enum(eventVisibilities).optional(),
  localStartDate: weddingDateInput.optional(),
  localEndDate: weddingDateInput.optional(),
  startsAt: instant.optional(),
  endsAt: instant.optional(),
  location: locationInput.optional(),
  dressCode: text(240).optional(),
  coverAssetId: planningId.optional(),
  coordinatorMembershipId: planningId.optional(),
});
const task = z.strictObject({
  title: text(160),
  description: text(2000).optional(),
  eventId: planningId.optional(),
  assignedMembershipId: planningId.optional(),
  priority: z.enum(priorities).optional(),
  status: z.enum(taskStatuses).optional(),
  dueDate: weddingDateInput.optional(),
});
const vendor = z.strictObject({
  businessName: text(160),
  category: text(80),
  contactPerson: text(120).optional(),
  phone: text(40)
    .regex(/^[+\d().\s-]+$/)
    .optional(),
  email: z.email().max(254).optional(),
  location: locationInput.optional(),
  websiteUrl: webUrl.optional(),
  socialUrl: webUrl.optional(),
  eventIds: z.array(planningId).max(30).optional(),
  agreedCostInPaise: paise.optional(),
  status: z.enum(vendorStatuses).optional(),
  notes: text(2000).optional(),
  googlePlaceId: text(255).optional(),
});
const expense = z.strictObject({
  title: text(160),
  amountInPaise: paise.min(1),
  category: text(80),
  expenseDate: weddingDateInput,
  eventId: planningId.optional(),
  vendorId: planningId.optional(),
  paidByMembershipId: planningId.optional(),
  paidByLabel: text(120).optional(),
  paymentMethod: z.enum(paymentMethods).optional(),
  notes: text(2000).optional(),
  receiptAssetId: planningId.optional(),
});
export const planningCreate = {
  events: event,
  tasks: task,
  vendors: vendor,
  expenses: expense,
};
const expectedRevision = z.number().int().nonnegative();
const rev = { expectedRevision };
export const planningPatch = {
  events: event.partial().extend({
    ...rev,
    description: event.shape.description.nullable(),
    localStartDate: event.shape.localStartDate.nullable(),
    localEndDate: event.shape.localEndDate.nullable(),
    startsAt: event.shape.startsAt.nullable(),
    endsAt: event.shape.endsAt.nullable(),
    location: event.shape.location.nullable(),
    dressCode: event.shape.dressCode.nullable(),
    coverAssetId: event.shape.coverAssetId.nullable(),
    coordinatorMembershipId: event.shape.coordinatorMembershipId.nullable(),
    confirmGuestImpact: z.boolean().optional(),
  }),
  tasks: task.partial().extend({
    ...rev,
    description: task.shape.description.nullable(),
    eventId: task.shape.eventId.nullable(),
    assignedMembershipId: task.shape.assignedMembershipId.nullable(),
    dueDate: task.shape.dueDate.nullable(),
  }),
  vendors: vendor
    .omit({ googlePlaceId: true })
    .partial()
    .extend({
      ...rev,
      contactPerson: vendor.shape.contactPerson.nullable(),
      phone: vendor.shape.phone.nullable(),
      email: vendor.shape.email.nullable(),
      location: vendor.shape.location.nullable(),
      websiteUrl: vendor.shape.websiteUrl.nullable(),
      socialUrl: vendor.shape.socialUrl.nullable(),
      agreedCostInPaise: vendor.shape.agreedCostInPaise.nullable(),
      notes: vendor.shape.notes.nullable(),
    }),
  expenses: expense.partial().extend({
    ...rev,
    eventId: expense.shape.eventId.nullable(),
    vendorId: expense.shape.vendorId.nullable(),
    paidByMembershipId: expense.shape.paidByMembershipId.nullable(),
    paidByLabel: expense.shape.paidByLabel.nullable(),
    paymentMethod: expense.shape.paymentMethod.nullable(),
    notes: expense.shape.notes.nullable(),
    receiptAssetId: expense.shape.receiptAssetId.nullable(),
  }),
};
export type PlanningKind = keyof typeof planningCreate;
const queryPage = (fallback: string, max: number) =>
  z
    .string()
    .regex(/^[1-9]\d*$/)
    .default(fallback)
    .transform(Number)
    .pipe(z.number().int().max(max));
const page = { page: queryPage("1", 10000), limit: queryPage("20", 100) };
const range = {
  from: weddingDateInput.optional(),
  to: weddingDateInput.optional(),
};
const q = text(100).optional();
const flag = z.enum(["true", "false"]).transform((value) => value === "true");
export const expenseFilters = z.strictObject({
  ...range,
  q,
  category: text(80).optional(),
  eventId: planningId.optional(),
  vendorId: planningId.optional(),
  paymentMethod: z.enum(paymentMethods).optional(),
});
export const planningQuery = {
  events: z.strictObject({
    ...page,
    ...range,
    q,
    status: z.enum(eventStatuses).optional(),
    visibility: z.enum(eventVisibilities).optional(),
  }),
  tasks: z.strictObject({
    ...page,
    q,
    status: z.enum(taskStatuses).optional(),
    priority: z.enum(priorities).optional(),
    eventId: planningId.optional(),
    assignedMembershipId: planningId.optional(),
    mine: flag.optional(),
    overdue: flag.optional(),
  }),
  vendors: z.strictObject({
    ...page,
    q,
    category: text(80).optional(),
    status: z.enum(vendorStatuses).optional(),
    eventId: planningId.optional(),
  }),
  expenses: expenseFilters.extend(page),
};
export const revisionQuery = z.strictObject({
  expectedRevision: z
    .string()
    .regex(/^\d+$/)
    .transform(Number)
    .pipe(expectedRevision),
  detach: flag.optional(),
});
export const calendarQuery = z
  .strictObject({ from: weddingDateInput, to: weddingDateInput })
  .refine(
    ({ from, to }) =>
      from <= to && (Date.parse(to) - Date.parse(from)) / 86400000 < 62,
  );
export const checklistInput = z.strictObject({
  itemKeys: z.array(text(80)).min(1).max(30),
  eventId: planningId.optional(),
});

type Revisioned = {
  id: string;
  revision: number;
  createdAt: string;
  updatedAt: string;
};
export type EventDTO = Revisioned &
  z.output<typeof event> & {
    status: (typeof eventStatuses)[number];
    visibility: (typeof eventVisibilities)[number];
  };
export type TaskDTO = Revisioned &
  z.output<typeof task> & {
    status: (typeof taskStatuses)[number];
    priority: (typeof priorities)[number];
    completedAt?: string;
    overdue: boolean;
    checklistTemplateKey?: string;
  };
export type VendorDTO = Revisioned &
  z.output<typeof vendor> & {
    status: (typeof vendorStatuses)[number];
    eventIds: string[];
    currency: "INR";
    source: "MANUAL" | "GOOGLE_PLACES";
  };
export type ExpenseDTO = Revisioned &
  z.output<typeof expense> & {
    currency: "INR";
    eventLabelSnapshot?: string;
    vendorLabelSnapshot?: string;
  };
export type PlanningDTO = {
  events: EventDTO;
  tasks: TaskDTO;
  vendors: VendorDTO;
  expenses: ExpenseDTO;
};
export type CalendarItem = {
  kind: "EVENT" | "TASK";
  id: string;
  title: string;
  localStartDate: string;
  localEndDate?: string;
  startsAt?: string;
  endsAt?: string;
  status: string;
};
export type ExpenseSummary = {
  currency: "INR";
  totalInPaise: number;
  byCategory: { category: string; amountInPaise: number }[];
  byEvent: { eventId?: string; label: string; amountInPaise: number }[];
  byVendor: { vendorId?: string; label: string; amountInPaise: number }[];
};
