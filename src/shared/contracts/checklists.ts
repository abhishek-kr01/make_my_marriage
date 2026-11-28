export const checklistTemplates = [
  {
    key: "wedding-essentials",
    name: "Wedding essentials",
    items: [
      { key: "date", title: "Finalize wedding date", priority: "HIGH" },
      { key: "venue", title: "Book wedding venue", priority: "HIGH" },
      { key: "catering", title: "Finalize caterer", priority: "HIGH" },
      { key: "photos", title: "Hire photographer", priority: "MEDIUM" },
      { key: "outfits", title: "Purchase wedding outfits", priority: "MEDIUM" },
    ],
  },
  {
    key: "guests-and-ceremony",
    name: "Guests and ceremony",
    items: [
      { key: "guests", title: "Prepare guest list", priority: "HIGH" },
      {
        key: "invitations",
        title: "Send wedding invitations",
        priority: "HIGH",
      },
      { key: "rsvp", title: "Confirm RSVP responses", priority: "MEDIUM" },
      {
        key: "rituals",
        title: "Prepare ritual requirements",
        priority: "MEDIUM",
      },
      {
        key: "vendors",
        title: "Confirm vendor arrangements",
        priority: "MEDIUM",
      },
    ],
  },
] as const;
