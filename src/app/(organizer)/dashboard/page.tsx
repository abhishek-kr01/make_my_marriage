import { redirect } from "next/navigation";
import Link from "next/link";
import {
  CalendarDays,
  CheckSquare,
  Heart,
  Store,
  Timer,
  UsersRound,
  Wallet,
} from "lucide-react";
import { pageAccount } from "@/server/auth/page-account";
import { weddingAccess } from "@/server/modules/weddings/wedding-access";
import { dashboardOverview } from "@/server/modules/weddings/dashboard-service";
import { weddingDto } from "@/server/modules/weddings/wedding-service";
import { RestoreSession } from "@/features/auth/session-controls";
import {
  OnboardingFrame,
  WorkspaceUnavailable,
} from "@/features/weddings/onboarding-frame";
import { WorkspaceShell } from "@/features/weddings/workspace-shell";
import { WorkspacePageHeader } from "@/features/weddings/workspace-page-header";
import { WeddingDateForm } from "@/features/weddings/wedding-date-form";
import {
  displayWeddingDate,
  localCalendarDate,
} from "@/shared/contracts/wedding-date";
import { formatPaise } from "@/shared/contracts/wedding-money";

export const metadata = {
  title: "Wedding overview | Make My Marriage",
  robots: { index: false },
};
const count = new Intl.NumberFormat("en-IN");
const percentLabel = (value: number | null) =>
  value === null ? "—" : Math.round(value) + "%";

export default async function DashboardPage() {
  const account = await pageAccount();
  if (!account)
    return (
      <OnboardingFrame signedIn={false}>
        <RestoreSession destination="/dashboard" />
      </OnboardingFrame>
    );
  const access = await weddingAccess(account.user.id);
  if (access.kind === "unavailable")
    return (
      <OnboardingFrame>
        <WorkspaceUnavailable />
      </OnboardingFrame>
    );
  if (access.kind !== "ready") redirect("/welcome");

  const overview = await dashboardOverview(access.wedding);
  const wedding = weddingDto(access.wedding);
  const firstName = account.user.name.split(/\s+/)[0];
  const today = localCalendarDate(new Date(overview.asOf), wedding.timezone);
  const days = wedding.weddingDate
    ? (Date.parse(wedding.weddingDate) - Date.parse(today)) / 86_400_000
    : null;
  const showCountdown =
    wedding.status === "PLANNING" && days !== null && days >= 0;
  const metrics = [
    {
      label: "Guests confirmed",
      value: count.format(overview.guests.confirmedAttendees),
      detail: "Response rate: " + percentLabel(overview.guests.responseRate),
      icon: UsersRound,
    },
    {
      label: "Actual expenses",
      value: formatPaise(overview.expenses.totalInPaise),
      detail: overview.recentExpenses.length
        ? "Recorded wedding expenses"
        : "No expenses recorded",
      icon: Wallet,
    },
    {
      label: "Tasks completed",
      value:
        count.format(overview.tasks.completed) +
        " of " +
        count.format(overview.tasks.total),
      detail: "Completion: " + percentLabel(overview.tasks.completionPercent),
      icon: CheckSquare,
    },
    {
      label: "Wedding events",
      value: count.format(overview.events.total),
      detail: overview.events.upcoming + " upcoming",
      icon: CalendarDays,
    },
    {
      label: "Vendors",
      value: count.format(overview.vendors.total),
      detail: overview.vendors.confirmed + " confirmed",
      icon: Store,
    },
  ];
  const sections = [
    {
      title: "Upcoming events",
      empty: "No upcoming events yet.",
      icon: CalendarDays,
      href: "/events",
      items: overview.upcomingEvents.map((event) => ({
        ...event,
        detail: displayWeddingDate(event.localStartDate),
      })),
    },
    {
      title: "Overdue tasks",
      empty: "No overdue tasks.",
      icon: CheckSquare,
      href: "/tasks",
      items: overview.overdueTasks.map((task) => ({
        ...task,
        detail: displayWeddingDate(task.dueDate),
      })),
    },
    {
      title: "Recent expenses",
      empty: "No expenses recorded.",
      icon: Wallet,
      href: "/expenses",
      items: overview.recentExpenses.map((expense) => ({
        ...expense,
        detail: formatPaise(expense.amountInPaise),
      })),
    },
  ];

  return (
    <WorkspaceShell
      account={{ ...account, membership: access.membership }}
      wedding={wedding}
    >
      <div className="workspace-page">
        <WorkspacePageHeader
          title={`Welcome, ${firstName}.`}
          description="Here’s what’s happening in your wedding workspace."
          actions={
            <time
              dateTime={today}
              className="text-sm font-medium text-muted-foreground"
            >
              {displayWeddingDate(today)}
            </time>
          }
        />
        <div className="space-y-4">
          <div className="min-w-0">
            <section
              aria-labelledby="wedding-title"
              className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-x-4 gap-y-2 rounded-xl border bg-card p-4 @sm:p-5 @2xl:grid-cols-[auto_minmax(0,1fr)_auto]"
            >
              <span className="rounded-lg bg-primary-tint p-3 text-primary">
                <Heart size={23} aria-hidden="true" />
              </span>
              <div className="min-w-0 space-y-1">
                <p className="break-words text-sm font-medium text-primary">
                  {wedding.couple.partnerOneName} &amp;{" "}
                  {wedding.couple.partnerTwoName}{" "}
                  <span className="ml-1 inline-block rounded-full bg-primary-tint px-2 py-1 text-xs">
                    {access.membership.role === "ADMIN" ? "Admin" : "Manager"}
                  </span>
                </p>
                <h2
                  id="wedding-title"
                  className="card-title font-editorial font-medium"
                >
                  {wedding.title}
                </h2>
                <p className="break-words text-sm text-muted-foreground">
                  {wedding.status === "COMPLETED" ? "Wedding completed · " : ""}
                  {wedding.weddingDate
                    ? displayWeddingDate(wedding.weddingDate)
                    : "Wedding date not set yet"}
                  {wedding.location?.city ? " · " + wedding.location.city : ""}
                </p>
                {!wedding.weddingDate && (
                  <p className="text-sm text-muted-foreground">
                    Add your wedding date whenever you’re ready.
                  </p>
                )}
              </div>
              <div className="col-span-2 flex min-w-0 flex-wrap items-center gap-x-5 gap-y-2 @sm:col-span-1 @sm:col-start-2 @2xl:col-start-3 @2xl:row-start-1 @2xl:self-center @2xl:justify-end">
                {showCountdown && (
                  <div
                    role="group"
                    aria-label="Wedding countdown"
                    className="flex min-w-0 items-center gap-3 rounded-lg bg-primary-tint px-4 py-2 text-primary"
                  >
                    <Timer size={20} aria-hidden="true" className="shrink-0" />
                    <div className="min-w-0 wrap-anywhere">
                      <p className="text-xs font-medium">Wedding countdown</p>
                      {days === 0 ? (
                        <p className="text-base font-semibold">
                          Wedding day is here
                        </p>
                      ) : (
                        <p className="text-sm font-medium">
                          <span className="text-2xl leading-tight font-semibold tabular-nums">
                            {count.format(days)}
                          </span>{" "}
                          {days === 1 ? "day to go" : "days to go"}
                        </p>
                      )}
                    </div>
                  </div>
                )}
                <WeddingDateForm date={wedding.weddingDate} />
              </div>
            </section>
          </div>
          <div
            aria-label="Wedding summary"
            className="grid grid-cols-[repeat(2,minmax(0,1fr))] gap-3 wrap-anywhere @lg:grid-cols-3 @min-[56rem]:grid-cols-5 @min-[56rem]:gap-4"
          >
            {metrics.map(({ label, value, detail, icon: Icon }) => (
              <section
                key={label}
                className="min-w-0 rounded-xl border bg-card p-3 @sm:p-4 @min-[68rem]:flex @min-[68rem]:items-start @min-[68rem]:gap-3"
              >
                <span className="mb-2 inline-flex size-8 shrink-0 items-center justify-center rounded-md bg-primary-tint text-primary @min-[68rem]:mb-0">
                  <Icon size={18} aria-hidden="true" />
                </span>
                <div className="min-w-0 space-y-1">
                  <h2 className="text-[0.875rem] font-medium text-muted-foreground">
                    {label}
                  </h2>
                  <p className="break-words text-[1.625rem] leading-tight font-semibold tabular-nums @md:text-[1.75rem] @min-[68rem]:text-[2rem]">
                    {value}
                  </p>
                  <p className="text-xs text-muted-foreground">{detail}</p>
                </div>
              </section>
            ))}
          </div>
        </div>
        <div className="grid items-start gap-4 @min-[48rem]:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
          {sections.map(({ title, empty, icon: Icon, items, href }) => (
            <section
              key={title}
              className="workspace-card space-y-3 @min-[48rem]:first:row-span-2"
            >
              <h2 className="card-title flex items-center gap-2">
                <Icon size={21} className="text-primary" aria-hidden="true" />
                {title}
              </h2>
              {items.length ? (
                <ul className="divide-y">
                  {items.map((item) => (
                    <li
                      key={item.id}
                      className="flex min-w-0 flex-wrap justify-between gap-2 py-2 text-sm"
                    >
                      <Link
                        className="break-words font-medium text-primary hover:underline"
                        href={href + "?record=" + item.id}
                      >
                        {item.name}
                      </Link>
                      <span className="text-muted-foreground">
                        {item.detail}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="rounded-md bg-background p-4 text-sm text-muted-foreground">
                  {empty}
                </p>
              )}
            </section>
          ))}
        </div>
      </div>
    </WorkspaceShell>
  );
}
