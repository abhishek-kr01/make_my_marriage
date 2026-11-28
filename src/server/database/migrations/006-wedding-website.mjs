/** @type {{id: string, collections: Record<string, import("mongoose").mongo.IndexDescription[]>}} */
export const weddingWebsiteMigration = {
  id: "006-wedding-website",
  collections: {
    wedding_websites: [
      { name: "one_website_per_wedding", key: { weddingId: 1 }, unique: true },
      { name: "unique_website_slug", key: { slug: 1 }, unique: true },
    ],
    livestreams: [
      {
        name: "one_stream_per_event",
        key: { weddingId: 1, eventId: 1 },
        unique: true,
      },
      {
        name: "wedding_stream_schedule",
        key: { weddingId: 1, enabled: 1, scheduledAt: 1 },
      },
    ],
    media_assets: [
      {
        name: "wedding_website_cover_cleanup",
        key: { weddingId: 1, purpose: 1, cleanupAfter: 1 },
      },
    ],
  },
};
