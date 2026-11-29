import { z } from "zod";
import type { PublicStream } from "./websites";
import { planningId } from "./planning";
import { accountEmail } from "./auth-input";
import type { EventDTO } from "./planning";
import type { DashboardDTO } from "./dashboard";
import type { DeliveryState } from "./guest-mail";

export const familySides = [
  "UNSPECIFIED",
  "PARTNER_ONE",
  "PARTNER_TWO",
  "MUTUAL",
] as const;
export const invitationStates = ["DRAFT", "ISSUED", "REVOKED"] as const;
export const rsvpStatuses = ["PENDING", "ACCEPTED", "DECLINED"] as const;
const text = (length: number) => z.string().trim().min(1).max(length);
const revision = z.number().int().nonnegative();
export const guestToken = z.string().regex(/^[\w-]{43}$/);
export const guestTokenInput = z.strictObject({ token: guestToken });
export const guestInput = z.strictObject({
  name: text(120),
  email: accountEmail.optional(),
  phone: text(40)
    .regex(/^[+\d().\s-]+$/)
    .optional(),
  category: text(80).optional(),
  familySide: z.enum(familySides).optional(),
  invitedEventIds: z.array(planningId).max(30).optional(),
  maxAdditionalGuests: z.number().int().min(0).max(50).optional(),
  notes: text(2000).optional(),
  invitationMessage: text(2000).optional(),
});
export const guestPatch = guestInput.partial().extend({
  email: guestInput.shape.email.nullable(),
  phone: guestInput.shape.phone.nullable(),
  category: guestInput.shape.category.nullable(),
  notes: guestInput.shape.notes.nullable(),
  invitationMessage: guestInput.shape.invitationMessage.nullable(),
  expectedRevision: revision,
  confirmEventChange: z.boolean().optional(),
});
export const guestDuplicateInput = guestInput.pick({
  name: true,
  email: true,
  phone: true,
});
const response = {
  additionalGuests: z.number().int().min(0).max(50),
  message: text(1000).optional(),
  expectedRevision: revision,
};
export const organizerResponse = z.strictObject({
  ...response,
  status: z.enum(rsvpStatuses),
});
export const guestResponse = z.strictObject({
  ...response,
  status: z.enum(["ACCEPTED", "DECLINED"]),
});
export const guestReply = z.strictObject({
  ...guestResponse.shape,
  token: guestToken,
});
export const guestSelection = z.strictObject({
  guestIds: z.array(planningId).min(1).max(100),
});
const page = (value: string, max: number) =>
  z
    .string()
    .regex(/^[1-9]\d*$/)
    .default(value)
    .transform(Number)
    .pipe(z.number().int().max(max));
export const guestQuery = z.strictObject({
  q: text(100).optional(),
  category: text(80).optional(),
  familySide: z.enum(familySides).optional(),
  eventId: planningId.optional(),
  invitationState: z.enum(invitationStates).optional(),
  rsvpStatus: z.enum(rsvpStatuses).optional(),
  page: page("1", 10000),
  limit: page("20", 100),
});
export const guestDelete = z.strictObject({
  expectedRevision: z.string().regex(/^\d+$/).transform(Number).pipe(revision),
});
export const importRow = guestInput.extend({
  rowNumber: z.number().int().min(2).max(1001),
});
export const importGuests = z.strictObject({
  rows: z.array(importRow).min(1).max(100),
  allowPossibleDuplicates: z.boolean(),
});

export type GuestInput = z.output<typeof guestInput>;
export type GuestMatch = Pick<
  GuestDto,
  "id" | "name" | "email" | "phone" | "category" | "familySide"
> & {
  matchedBy: ("name" | "email" | "phone")[];
};
export type GuestPatch = z.output<typeof guestPatch>;
export type GuestFilters = z.output<typeof guestQuery>;
export type ImportRow = z.output<typeof importRow>;
export type ImportIssue = {
  rowNumber: number;
  field?: string;
  code: string;
  message: string;
};
export type RSVPStatus = (typeof rsvpStatuses)[number];
export type InvitationState = (typeof invitationStates)[number];
export type OrganizerResponse = z.output<typeof organizerResponse>;
export type RSVPDto = {
  status: RSVPStatus;
  additionalGuests: number;
  message?: string;
  respondedAt?: string;
  source?: "GUEST" | "ORGANIZER";
};
export type GuestDto = GuestInput & {
  id: string;
  revision: number;
  createdAt: string;
  updatedAt: string;
  familySide: (typeof familySides)[number];
  invitedEventIds: string[];
  maxAdditionalGuests: number;
  invitationState: InvitationState;
  hasActiveInvitation: boolean;
  latestInvitationEmail?: DeliveryState;
  rsvp: RSVPDto;
  confirmedAttendees: number;
  remindersOptedOut: boolean;
};
export type InvitationDto = {
  guestId: string;
  status: "ISSUED" | "REVOKED";
  generation: number;
  issuedAt: string;
  expiresAt?: string;
  revokedAt?: string;
};
export type PublicRSVP = Omit<RSVPDto, "source"> & {
  revision: number;
  confirmedAttendees: number;
};
export type GuestInvitationView = {
  recipientName: string;
  couple: { partnerOneName: string; partnerTwoName: string };
  weddingTitle: string;
  weddingDate?: string;
  timezone: string;
  events: Array<
    Pick<
      EventDTO,
      | "id"
      | "name"
      | "description"
      | "localStartDate"
      | "localEndDate"
      | "startsAt"
      | "endsAt"
      | "location"
      | "dressCode"
      | "status"
    >
  >;
  invitationMessage?: string;
  website?: { slug: string; url: string };
  livestreams: PublicStream[];
  rsvp: PublicRSVP;
  maxAdditionalGuests: number;
  rsvpDeadlineAt?: string;
  canRespond: boolean;
  remindersOptedOut: boolean;
};
export type GuestStats = DashboardDTO["guests"] & {
  byEvent: Array<{
    eventId: string;
    issued: number;
    confirmedAttendees: number;
  }>;
};
