import { z } from "zod";
import { accountEmail, newPassword } from "./auth-input";

export const organizerRole = z.enum(["ADMIN", "MANAGER"]);
export const invitationStatus = z.enum([
  "PENDING",
  "ACCEPTED",
  "CANCELLED",
  "EXPIRED",
]);
export const memberStatus = z.enum(["ACTIVE", "REMOVED", "LEFT"]);
export const invitationToken = z.string().regex(/^[A-Za-z0-9_-]{43}$/);
export const invitationPreviewInput = z.strictObject({
  token: invitationToken,
});
export const inviteOrganizerInput = z.strictObject({
  email: accountEmail,
  role: organizerRole,
});
export const acceptOrganizerInput = z.strictObject({
  token: invitationToken,
  name: z.string().trim().min(1).max(100).optional(),
  newPassword: newPassword.optional(),
});
export const editOrganizerInput = z
  .strictObject({
    role: organizerRole.optional(),
    relationshipLabel: z.string().trim().min(1).max(120).nullable().optional(),
  })
  .refine((input) => Object.keys(input).length > 0);
export const leaveOrganizerInput = z.strictObject({
  confirmation: z.literal("LEAVE_WEDDING"),
});
const pageNumber = (fallback: string, max: number) =>
  z
    .string()
    .regex(/^[1-9]\d*$/)
    .default(fallback)
    .transform(Number)
    .pipe(z.number().int().min(1).max(max));
export const memberListInput = z.strictObject({
  status: memberStatus.default("ACTIVE"),
  page: pageNumber("1", 10000),
  limit: pageNumber("20", 100),
});
export const invitationListInput = z.strictObject({
  status: invitationStatus.optional(),
  page: pageNumber("1", 10000),
  limit: pageNumber("20", 100),
});

export type OrganizerRole = z.infer<typeof organizerRole>;
export type InvitationStatus = z.infer<typeof invitationStatus>;
export type MemberStatus = z.infer<typeof memberStatus>;
export type OrganizerEmailStatus =
  | "PENDING"
  | "SENDING"
  | "ACCEPTED"
  | "DELIVERED"
  | "BOUNCED"
  | "FAILED"
  | "SKIPPED"
  | "UNKNOWN";
export type OrganizerDTO = {
  id: string;
  userId: string;
  name: string;
  email: string;
  role: OrganizerRole;
  status: MemberStatus;
  relationshipLabel?: string;
  joinedAt: string;
  createdAt: string;
  updatedAt: string;
};
export type OrganizerInvitationDTO = {
  id: string;
  recipientEmail: string;
  role: OrganizerRole;
  status: InvitationStatus;
  expiresAt: string;
  acceptedAt?: string;
  emailStatus?: OrganizerEmailStatus;
  emailFailureCode?: string;
  emailNeedsReview?: boolean;
  createdAt: string;
  updatedAt: string;
};
export type OrganizerInvitePreview = Pick<
  OrganizerInvitationDTO,
  "recipientEmail" | "role" | "expiresAt"
> & { weddingTitle: string };
export type Page<T> = {
  data: T[];
  meta: { page: number; limit: number; total: number; totalPages: number };
};
