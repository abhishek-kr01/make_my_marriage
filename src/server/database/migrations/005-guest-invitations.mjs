/** @type {{id: string, collections: Record<string, import("mongoose").mongo.IndexDescription[]>}} */
export const guestInvitationMigration = {
  id: "005-guest-invitations",
  collections: {
    guests: [
      {
        name: "wedding_guest_list",
        key: { weddingId: 1, createdAt: -1, _id: -1 },
      },
      {
        name: "wedding_guest_email",
        key: { weddingId: 1, normalizedEmail: 1 },
      },
      {
        name: "wedding_guest_rsvp",
        key: { weddingId: 1, invitationState: 1, "rsvp.status": 1 },
      },
      {
        name: "wedding_event_attendance",
        key: { weddingId: 1, invitedEventIds: 1, "rsvp.status": 1 },
      },
      {
        name: "wedding_guest_group",
        key: { weddingId: 1, familySide: 1, category: 1 },
      },
    ],
    guest_invitations: [
      {
        name: "guest_invitation_digest",
        key: { tokenDigest: 1 },
        unique: true,
      },
      {
        name: "wedding_current_guest_invitation",
        key: { weddingId: 1, guestId: 1 },
        unique: true,
      },
    ],
    email_campaigns: [
      {
        name: "wedding_campaign_request",
        key: { weddingId: 1, requestKey: 1 },
        unique: true,
      },
      {
        name: "wedding_campaigns",
        key: { weddingId: 1, createdAt: -1, _id: -1 },
      },
      { name: "campaign_build_recovery", key: { status: 1, updatedAt: 1 } },
    ],
    email_deliveries: [
      {
        name: "wedding_campaign_delivery",
        key: { weddingId: 1, campaignId: 1, status: 1 },
      },
      {
        name: "wedding_guest_delivery_history",
        key: { weddingId: 1, guestId: 1, createdAt: -1 },
      },
    ],
  },
};
