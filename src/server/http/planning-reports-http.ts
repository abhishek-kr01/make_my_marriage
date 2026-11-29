import "server-only";
import { NextResponse, type NextRequest } from "next/server";
import { accessCookie } from "@/config/auth-config";
import { authenticatedAccount } from "@/server/modules/auth/auth-service";
import {
  invalidPlanning,
  planningReport,
} from "@/server/modules/planning/planning-read";
import { listOrganizers } from "@/server/modules/organizers/organizer-members";
import { expenseFilters, planningQuery } from "@/shared/contracts/planning";
import { endpoint } from "./auth-http";
import { csvResponse } from "./csv-response";

const eventReportFilters = planningQuery.events.pick({ from: true, to: true });
const vendorReportFilters = planningQuery.vendors.omit({
  page: true,
  limit: true,
});

function query(req: NextRequest) {
  const params = [...req.nextUrl.searchParams];
  if (new Set(params.map(([name]) => name)).size !== params.length)
    throw invalidPlanning("Check your report filters.");
  return Object.fromEntries(params);
}
async function account(req: NextRequest) {
  return (await authenticatedAccount(req.cookies.get(accessCookie)?.value))
    .identity.userId;
}

export const expensesReport = endpoint(
  async (req) => {
    const id = await account(req);
    const filters = expenseFilters.safeParse(query(req));
    if (
      !filters.success ||
      (filters.data.from &&
        filters.data.to &&
        filters.data.from > filters.data.to)
    )
      throw invalidPlanning("Check your report filters.");
    const [rows, organizers] = await Promise.all([
      planningReport("expenses", id, filters.data),
      listOrganizers(id, { status: "ACTIVE", page: 1, limit: 100 }),
    ]);
    const names = new Map(organizers.data.map((row) => [row.id, row.name]));
    return csvResponse("expenses", [
      [
        "title",
        "date",
        "amountInPaise",
        "currency",
        "category",
        "event",
        "vendor",
        "payer",
        "paymentMethod",
        "notes",
      ],
      ...rows.data.map((row) => [
        row.title,
        row.expenseDate,
        row.amountInPaise,
        row.currency,
        row.category,
        row.eventLabelSnapshot,
        row.vendorLabelSnapshot,
        row.paidByLabel ??
          (row.paidByMembershipId
            ? names.get(row.paidByMembershipId)
            : undefined),
        row.paymentMethod,
        row.notes,
      ]),
    ]);
  },
  { mutation: false },
);

export const vendorsReport = endpoint(
  async (req) => {
    const id = await account(req);
    const filters = vendorReportFilters.safeParse(query(req));
    if (!filters.success) throw invalidPlanning("Check your report filters.");
    const rows = await planningReport("vendors", id, filters.data);
    return csvResponse("vendors", [
      [
        "businessName",
        "category",
        "contactPerson",
        "phone",
        "email",
        "status",
        "agreedCostInPaise",
        "currency",
        "address",
      ],
      ...rows.data.map((row) => [
        row.businessName,
        row.category,
        row.contactPerson,
        row.phone,
        row.email,
        row.status,
        row.agreedCostInPaise,
        row.currency,
        row.location
          ? [
              row.location.addressLine1,
              row.location.addressLine2,
              row.location.locality,
              row.location.city,
              row.location.state,
              row.location.postalCode,
            ]
              .filter(Boolean)
              .join(", ")
          : undefined,
      ]),
    ]);
  },
  { mutation: false },
);

export const eventScheduleReport = endpoint(
  async (req) => {
    const id = await account(req);
    const filters = eventReportFilters.safeParse(query(req));
    if (
      !filters.success ||
      (filters.data.from &&
        filters.data.to &&
        filters.data.from > filters.data.to)
    )
      throw invalidPlanning("Check your report filters.");
    const report = await planningReport("events", id, filters.data);
    return NextResponse.json({
      data: { timezone: report.timezone, events: report.data },
    });
  },
  { mutation: false },
);
