import "server-only";
import type { Types } from "mongoose";
import type {
  CampaignState,
  CampaignType,
  DeliveryState,
} from "@/shared/contracts/guest-mail";
import { guestStore } from "./guest-store";

export type Campaign = {
  _id: Types.ObjectId;
  weddingId: Types.ObjectId;
  type: CampaignType;
  status: CampaignState;
  requestKey: string;
  fingerprint: string;
  createdByUserId: Types.ObjectId;
  guestIds: Types.ObjectId[];
  recipientConfirmation?: {
    recipientEmail: string;
    invitationGeneration: number;
  };
  reviewedRecipients?: Record<
    string,
    { recipientEmail: string; invitationGeneration: number }
  >;
  buildCursor: number;
  createdAt: Date;
  updatedAt: Date;
  completedAt?: Date;
};
export type CampaignDelivery = {
  _id: Types.ObjectId;
  weddingId: Types.ObjectId;
  scope: "WEDDING";
  campaignId: Types.ObjectId;
  guestId: Types.ObjectId;
  purpose: CampaignType;
  recipientEmail: string;
  dedupeKey: string;
  credentialGeneration: number;
  invitationFingerprint?: string;
  encryptedPayload?: string;
  payloadKeyVersion: "1";
  status: DeliveryState;
  createdAt: Date;
  updatedAt: Date;
  failureCode?: string;
  providerEmailId?: string;
  acceptedAt?: Date;
  deliveredAt?: Date;
  bouncedAt?: Date;
  lastProviderEventAt?: Date;
  purgeAt?: Date;
};
export type CampaignJob = {
  _id: Types.ObjectId;
  scope: "WEDDING";
  type: "EMAIL_BATCH";
  purpose: "GUEST_CAMPAIGN";
  weddingId: Types.ObjectId;
  campaignId: Types.ObjectId;
  payload: { deliveryIds: [Types.ObjectId] };
  dedupeKey: string;
  status:
    | "PENDING"
    | "PROCESSING"
    | "COMPLETED"
    | "FAILED"
    | "CANCELLED"
    | "NEEDS_REVIEW";
  providerIdempotencyKey: string;
  attemptCount: number;
  leaseGeneration: number;
  nextAttemptAt: Date;
  createdAt: Date;
  leaseOwner?: string;
  leaseUntil?: Date;
  firstDispatchAt?: Date;
  quotaReservedAt?: Date;
  dispatchState: "NOT_STARTED" | "ATTEMPTED" | "CONFIRMED" | "UNKNOWN";
  finishedAt?: Date;
  purgeAt?: Date;
};
export async function guestMailStore() {
  const { db, connection } = await guestStore();
  return {
    connection,
    campaigns: db.collection<Campaign>("email_campaigns"),
    deliveries: db.collection<CampaignDelivery>("email_deliveries"),
    jobs: db.collection<CampaignJob>("jobs"),
  };
}
