/** @type {{id: string, collections: Record<string, import("mongoose").mongo.IndexDescription[]>}} */
export const privateMediaMigration = {
  id: "007-private-media",
  collections: {
    albums: [
      {
        name: "wedding_albums",
        key: { weddingId: 1, lifecycle: 1, createdAt: -1, _id: -1 },
      },
      { name: "wedding_event_album", key: { weddingId: 1, eventId: 1 } },
      { name: "deleting_albums", key: { lifecycle: 1, updatedAt: 1 } },
    ],
    media_assets: [
      {
        name: "wedding_album_photos",
        key: { weddingId: 1, albumId: 1, status: 1, createdAt: -1, _id: -1 },
      },
      {
        name: "wedding_media_lookup",
        key: { weddingId: 1, purpose: 1, status: 1 },
      },
      {
        name: "user_media_lookup",
        key: { ownerUserId: 1, purpose: 1, status: 1 },
      },
      {
        name: "unique_media_staging_key",
        key: { "upload.stagingKey": 1 },
        unique: true,
        sparse: true,
      },
      { name: "media_cleanup", key: { status: 1, cleanupAfter: 1 } },
      {
        name: "media_job_due",
        key: { status: 1, "job.nextAt": 1, "job.expiresAt": 1 },
      },
      { name: "media_staging_cleanup", key: { stagingCleanupAt: 1 } },
    ],
    gallery_access_links: [
      {
        name: "one_gallery_link_per_wedding",
        key: { weddingId: 1 },
        unique: true,
      },
      {
        name: "unique_gallery_link_digest",
        key: { tokenDigest: 1 },
        unique: true,
      },
    ],
    abuse_reports: [
      { name: "open_abuse_reports", key: { status: 1, createdAt: 1 } },
      { name: "wedding_abuse_reports", key: { weddingId: 1, createdAt: -1 } },
      {
        name: "abuse_report_retention",
        key: { purgeAt: 1 },
        expireAfterSeconds: 0,
      },
    ],
  },
};
