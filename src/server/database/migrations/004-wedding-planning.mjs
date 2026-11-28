/** @type {{id: string, collections: Record<string, import("mongoose").mongo.IndexDescription[]>}} */
export const weddingPlanningMigration = {
  id: "004-wedding-planning",
  collections: {
    events: [
      {
        name: "wedding_schedule",
        key: { weddingId: 1, localStartDate: 1, startsAt: 1, _id: 1 },
      },
      {
        name: "wedding_event_status",
        key: { weddingId: 1, status: 1, localStartDate: 1 },
      },
    ],
    tasks: [
      {
        name: "wedding_task_board",
        key: { weddingId: 1, status: 1, dueDate: 1, _id: 1 },
      },
      {
        name: "wedding_assignee_tasks",
        key: { weddingId: 1, assignedMembershipId: 1, status: 1, dueDate: 1 },
      },
      { name: "wedding_event_tasks", key: { weddingId: 1, eventId: 1 } },
      {
        name: "wedding_checklist_item",
        key: { weddingId: 1, checklistDedupKey: 1 },
        unique: true,
        partialFilterExpression: { checklistDedupKey: { $type: "string" } },
      },
    ],
    vendors: [
      {
        name: "wedding_vendor_status",
        key: { weddingId: 1, status: 1, businessName: 1 },
      },
      { name: "wedding_vendor_category", key: { weddingId: 1, category: 1 } },
      { name: "wedding_event_vendors", key: { weddingId: 1, eventIds: 1 } },
      { name: "wedding_vendor_place", key: { weddingId: 1, googlePlaceId: 1 } },
    ],
    expenses: [
      {
        name: "wedding_expense_history",
        key: { weddingId: 1, expenseDate: -1, _id: -1 },
      },
      {
        name: "wedding_expense_category",
        key: { weddingId: 1, category: 1, expenseDate: -1 },
      },
      {
        name: "wedding_event_expenses",
        key: { weddingId: 1, eventId: 1, expenseDate: -1 },
      },
      {
        name: "wedding_vendor_expenses",
        key: { weddingId: 1, vendorId: 1, expenseDate: -1 },
      },
      {
        name: "wedding_receipt_attachment",
        key: { weddingId: 1, receiptAssetId: 1 },
        unique: true,
        partialFilterExpression: { receiptAssetId: { $type: "objectId" } },
      },
    ],
  },
};
