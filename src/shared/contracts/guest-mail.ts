import { z } from "zod";
import { planningId } from "./planning";
export const campaignTypes = ["GUEST_INVITATION", "RSVP_REMINDER"] as const;
export const campaignStates = [
  "BUILDING",
  "READY",
  "RUNNING",
  "COMPLETED",
  "PARTIAL",
  "CANCELLED",
] as const;
export const deliveryStates = [
  "PENDING",
  "SENDING",
  "ACCEPTED",
  "DELIVERED",
  "BOUNCED",
  "FAILED",
  "SKIPPED",
  "UNKNOWN",
] as const;
export const campaignInput = z.strictObject({
  type: z.enum(campaignTypes),
  selection: z.discriminatedUnion("mode", [
    z.strictObject({
      mode: z.literal("SELECTED"),
      guestIds: z.array(planningId).min(1).max(500),
    }),
    z.strictObject({ mode: z.literal("ALL_ELIGIBLE") }),
  ]),
});
const page = (fallback: string, max: number) =>
  z
    .string()
    .regex(/^[1-9]\d*$/)
    .default(fallback)
    .transform(Number)
    .pipe(z.number().int().max(max));
const pagination = { page: page("1", 10000), limit: page("20", 100) };
export const campaignQuery = z.strictObject({
  ...pagination,
  type: z.enum(campaignTypes).optional(),
  status: z.enum(campaignStates).optional(),
});
export const deliveryQuery = z.strictObject({
  ...pagination,
  status: z.enum(deliveryStates).optional(),
});
export const retryDeliveryInput = z.strictObject({
  deliveryIds: z.array(planningId).min(1).max(100).optional(),
});
export type CampaignInput = z.output<typeof campaignInput>;
export type CampaignType = (typeof campaignTypes)[number];
export type CampaignState = (typeof campaignStates)[number];
export type DeliveryState = (typeof deliveryStates)[number];
export type CampaignDto = {
  id: string;
  type: CampaignType;
  status: CampaignState;
  expectedDeliveryCount: number;
  counts: Record<DeliveryState, number>;
  createdAt: string;
  updatedAt: string;
  completedAt?: string;
  nextAttemptAt?: string;
};
