import Link from "next/link";
import {
  ProtectedSession,
  RestoreSession,
} from "@/features/auth/session-controls";
import { titleCase, zonedTime } from "@/features/planning/planning-display";
import { PrintSchedule } from "@/features/settings/print-schedule";
import {
  OnboardingFrame,
  WorkspaceUnavailable,
} from "@/features/weddings/onboarding-frame";
import { pageAccount } from "@/server/auth/page-account";
import { planningReport } from "@/server/modules/planning/planning-read";
import { weddingAccess } from "@/server/modules/weddings/wedding-access";
import { planningQuery } from "@/shared/contracts/planning";
import { displayWeddingDate } from "@/shared/contracts/wedding-date";

export const metadata = {
  title: "Printable schedule | Make My Marriage",
  robots: { index: false },
};

const dateField =
  "field-control block w-full rounded-md border bg-card px-3 @max-[18rem]:px-1";

export default async function SchedulePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const account = await pageAccount();
  if (!account)
    return (
      <OnboardingFrame signedIn={false}>
        <RestoreSession destination="/reports/schedule" />
      </OnboardingFrame>
    );
  const access = await weddingAccess(account.user.id);
  if (access.kind !== "ready")
    return (
      <OnboardingFrame>
        <WorkspaceUnavailable />
      </OnboardingFrame>
    );
  const params = await searchParams;
  const normalized = Object.fromEntries(
    Object.entries(params).filter(([, value]) => value !== ""),
  );
  const filters = planningQuery.events
    .pick({ from: true, to: true })
    .safeParse(normalized);
  if (
    !filters.success ||
    (filters.data.from &&
      filters.data.to &&
      filters.data.from > filters.data.to)
  )
    return (
      <main className="invitation-container space-y-3 py-8">
        <Link href="/reports">Back to reports</Link>
        <p role="alert">Choose a valid date range.</p>
      </main>
    );
  const schedule = await planningReport(
    "events",
    account.user.id,
    filters.data,
  );
  return (
    <ProtectedSession
      userId={account.user.id}
      weddingId={access.membership.weddingId}
    >
      <main className="invitation-container @container space-y-5 py-8 print:max-w-none print:p-0">
        <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
          <Link href="/reports" className="text-primary underline">
            Back to reports
          </Link>
          <PrintSchedule />
        </div>
        <header className="space-y-1 wrap-anywhere">
          <h1 className="page-title workspace-title">Event schedule</h1>
          <p>
            {schedule.title} · {schedule.timezone}
          </p>
        </header>
        <form className="workspace-card flex flex-wrap items-end gap-3 @max-[18rem]:px-2 print:hidden">
          <label className="block min-w-0 max-w-full text-sm font-medium @max-[18rem]:basis-full">
            From{" "}
            <input
              name="from"
              type="date"
              defaultValue={filters.data.from}
              className={dateField}
            />
          </label>
          <label className="block min-w-0 max-w-full text-sm font-medium @max-[18rem]:basis-full">
            To{" "}
            <input
              name="to"
              type="date"
              defaultValue={filters.data.to}
              className={dateField}
            />
          </label>
          <button className="min-h-11 rounded-md border px-3 text-sm font-medium">
            Filter dates
          </button>
        </form>
        {!schedule.data.length && <p>No events in this date range.</p>}
        <ol className="divide-y rounded-lg border bg-card print:border-0">
          {schedule.data.map((event) => (
            <li className="break-inside-avoid space-y-1 p-4" key={event.id}>
              <h2 className="card-title">{event.name}</h2>
              <p className="text-sm">
                {event.localStartDate
                  ? displayWeddingDate(event.localStartDate)
                  : "Date to be set"}
                {event.startsAt &&
                  " · " + zonedTime(event.startsAt, schedule.timezone)}{" "}
                · {titleCase(event.status)}
              </p>
              {event.location?.venueName && (
                <p className="text-sm">{event.location.venueName}</p>
              )}
            </li>
          ))}
        </ol>
      </main>
    </ProtectedSession>
  );
}
