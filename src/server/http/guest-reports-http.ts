import "server-only";
import { NextResponse, type NextRequest } from "next/server";
import { accessCookie } from "@/config/auth-config";
import { authenticatedAccount } from "@/server/modules/auth/auth-service";
import { invalidPlanning } from "@/server/modules/planning/planning-read";
import { guestStats, listGuests } from "@/server/modules/guests/guest-service";
import {
  planningStore,
  type PlanningRow,
} from "@/server/modules/planning/planning-store";
import { requireWeddingAccess } from "@/server/modules/weddings/wedding-access";
import { guestQuery, type GuestDto } from "@/shared/contracts/guests";
import { endpoint } from "./auth-http";

function cell(value: string | number | undefined) {
  let text = String(value ?? "");
  if (
    /^[\s]*[\t\r\n]/.test(text) ||
    /^[=+\-@]/.test(text.replace(/^[\s\p{Cc}\p{Cf}]+/u, ""))
  )
    text = "'" + text;
  return '"' + text.replace(/"/g, '""') + '"';
}
export function guestReport(
  type: "guests" | "confirmed-guests" | "rsvp-summary",
) {
  return endpoint(
    async (req: NextRequest) => {
      const { identity } = await authenticatedAccount(
        req.cookies.get(accessCookie)?.value,
      );
      const params = [...req.nextUrl.searchParams];
      const allowed =
        type === "rsvp-summary"
          ? ["eventId"]
          : type === "confirmed-guests"
            ? ["eventId", "category", "familySide"]
            : [
                "eventId",
                "category",
                "familySide",
                "q",
                "rsvpStatus",
                "invitationState",
              ];
      if (
        params.some(([key]) => !allowed.includes(key)) ||
        new Set(params.map(([key]) => key)).size !== params.length
      )
        throw invalidPlanning("Check your report filters.");
      const filters = guestQuery.safeParse({
        ...Object.fromEntries(params),
        limit: "100",
      });
      if (!filters.success) throw invalidPlanning("Check your report filters.");
      const rows: GuestDto[] = [];
      let lines: Array<Array<string | number | undefined>>;
      if (type === "rsvp-summary" && !filters.data.eventId) {
        const overall = await guestStats(identity.userId);
        lines = [
          ["issued", "accepted", "declined", "pending", "confirmedAttendees"],
          [
            overall.issued,
            overall.accepted,
            overall.declined,
            overall.pending,
            overall.confirmedAttendees,
          ],
        ];
      } else {
        for (let page = 1; page <= 20; page++) {
          const result = await listGuests(identity.userId, {
            ...filters.data,
            page,
          });
          rows.push(...result.data);
          if (page >= result.meta.totalPages) break;
        }
        if (type === "rsvp-summary") {
          const stats = await guestStats(identity.userId);
          const event = stats.byEvent.find(
            (event) => event.eventId === filters.data.eventId,
          );
          const accepted = event
            ? rows.filter((row) => row.confirmedAttendees > 0).length
            : 0;
          lines = [
            ["eventId", "issued", "accepted", "confirmedAttendees"],
            [
              filters.data.eventId,
              event?.issued ?? 0,
              accepted,
              event?.confirmedAttendees ?? 0,
            ],
          ];
        } else {
          const currentEvent =
            filters.data.eventId && type === "confirmed-guests"
              ? (await guestStats(identity.userId)).byEvent.some(
                  (event) => event.eventId === filters.data.eventId,
                )
              : true;
          const selection =
            type === "confirmed-guests"
              ? rows.filter((row) => currentEvent && row.confirmedAttendees > 0)
              : rows;
          const { wedding } = await requireWeddingAccess(identity.userId);
          const db = await planningStore();
          const events = await db
            .collection<PlanningRow>("events")
            .find({ weddingId: wedding._id }, { projection: { name: 1 } })
            .toArray();
          const eventNames = new Map(
            events.map((event) => [String(event._id), event.name]),
          );
          lines = [
            [
              "name",
              "email",
              "phone",
              "category",
              "familySide",
              "invitationState",
              "rsvpStatus",
              "additionalGuests",
              "confirmedAttendees",
              "invitedEvents",
            ],
            ...selection.map((row) => [
              row.name,
              row.email,
              row.phone,
              row.category,
              row.familySide,
              row.invitationState,
              row.rsvp.status,
              row.rsvp.additionalGuests,
              row.confirmedAttendees,
              row.invitedEventIds
                .map((id) => eventNames.get(id))
                .filter(Boolean)
                .join(" | "),
            ]),
          ];
        }
      }
      return new NextResponse(
        lines.map((row) => row.map(cell).join(",")).join("\r\n") + "\r\n",
        {
          headers: {
            "Content-Type": "text/csv; charset=utf-8",
            "Content-Disposition": 'attachment; filename="' + type + '.csv"',
            "X-Content-Type-Options": "nosniff",
          },
        },
      );
    },
    { mutation: false },
  );
}
