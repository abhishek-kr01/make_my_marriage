import { redirect } from "next/navigation";
import Link from "next/link";
import {
  ArrowRight,
  CalendarDays,
  CheckSquare,
  Store,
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
      href: "/guests",
      value: count.format(overview.guests.confirmedAttendees),
      detail: "Response rate: " + percentLabel(overview.guests.responseRate),
      icon: UsersRound,
    },
    {
      label: "Actual expenses",
      href: "/expenses",
      value: formatPaise(overview.expenses.totalInPaise),
      detail: overview.recentExpenses.length
        ? "Recorded wedding expenses"
        : "No expenses recorded",
      icon: Wallet,
    },
    {
      label: "Tasks completed",
      href: "/tasks",
      value:
        count.format(overview.tasks.completed) +
        " of " +
        count.format(overview.tasks.total),
      detail: "Completion: " + percentLabel(overview.tasks.completionPercent),
      icon: CheckSquare,
    },
    {
      label: "Wedding events",
      href: "/events",
      value: count.format(overview.events.total),
      detail: overview.events.upcoming + " upcoming",
      icon: CalendarDays,
    },
    {
      label: "Vendors",
      href: "/vendors",
      value: count.format(overview.vendors.total),
      detail: overview.vendors.confirmed + " confirmed",
      icon: Store,
    },
  ];
  const quickLinks = [
    { label: "Open calendar", href: "/calendar", icon: CalendarDays },
    { label: "Review tasks", href: "/tasks", icon: CheckSquare },
    { label: "Manage guests", href: "/guests", icon: UsersRound },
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
      <div className="workspace-page workspace-overview">
        <WorkspacePageHeader
          title={`Welcome, ${firstName}.`}
          description="Your wedding at a glance."
          actions={
            <time dateTime={today} className="text-sm text-muted-foreground">
              {displayWeddingDate(today)}
            </time>
          }
        />

        <section
          aria-labelledby="wedding-title"
          className="editorial-surface overflow-hidden rounded-xl border"
        >
          <div className="grid items-start gap-4 p-4 sm:p-5 @min-[36rem]:grid-cols-[minmax(0,1fr)_auto]">
            <div className="min-w-0 space-y-2">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                <p className="font-medium text-primary wrap-anywhere">
                  {wedding.couple.partnerOneName} &amp;{" "}
                  {wedding.couple.partnerTwoName}
                </p>
                <span className="rounded-full border border-primary/15 bg-card px-2 py-0.5 text-xs font-medium text-primary">
                  {access.membership.role === "ADMIN" ? "Admin" : "Manager"}
                </span>
              </div>
              <h2 id="wedding-title" className="section-title">
                {wedding.title}
              </h2>
              <p className="text-sm text-muted-foreground wrap-anywhere">
                {wedding.status === "COMPLETED" ? "Wedding completed · " : ""}
                {wedding.weddingDate
                  ? displayWeddingDate(wedding.weddingDate)
                  : "Wedding date not set yet"}
                {wedding.location?.city ? " · " + wedding.location.city : ""}
              </p>
            </div>
            <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1 @min-[36rem]:flex-col @min-[36rem]:items-end">
              {showCountdown && (
                <div
                  role="group"
                  aria-label="Wedding countdown"
                  className="min-w-0 text-primary wrap-anywhere @min-[36rem]:text-end"
                >
                  <p className="text-xs font-semibold">Wedding countdown</p>
                  {days === 0 ? (
                    <p className="font-semibold">Wedding day is here</p>
                  ) : (
                    <p className="text-sm">
                      <span className="font-editorial text-3xl leading-none tabular-nums">
                        {count.format(days)}
                      </span>{" "}
                      {days === 1 ? "day to go" : "days to go"}
                    </p>
                  )}
                </div>
              )}
              <WeddingDateForm date={wedding.weddingDate} />
            </div>
          </div>
          <nav
            aria-label="Planning shortcuts"
            className="flex flex-wrap gap-x-4 border-t border-primary/10 bg-card/60 px-4 sm:px-5"
          >
            {quickLinks.map(({ label, href, icon: Icon }) => (
              <Link
                key={href}
                href={href}
                className="inline-flex min-h-11 min-w-0 items-center gap-2 rounded-md text-sm font-semibold text-primary underline-offset-4 hover:underline"
              >
                <Icon size={16} className="shrink-0" aria-hidden="true" />
                {label}
              </Link>
            ))}
          </nav>
        </section>

        <div className="grid items-start gap-(--workspace-section-gap) @min-[50rem]:grid-cols-[minmax(0,1.5fr)_minmax(18rem,1fr)]">
          <section aria-labelledby="agenda-title" className="workspace-panel">
            <header className="workspace-panel-header">
              <h2 id="agenda-title" className="card-title">
                Planning agenda
              </h2>
            </header>
            {sections.map(({ title, empty, icon: Icon, items, href }) => (
              <section
                key={title}
                className="border-t px-(--workspace-inset) first:border-t-0"
              >
                <div className="flex flex-wrap items-center justify-between gap-x-3">
                  <h3 className="flex min-w-0 items-center gap-2 text-sm font-semibold">
                    <Icon
                      size={17}
                      className="shrink-0 text-primary"
                      aria-hidden="true"
                    />
                    {title}
                  </h3>
                  <Link
                    href={href}
                    aria-label={"View " + title.toLowerCase()}
                    className="inline-flex min-h-11 items-center gap-1 rounded-md text-sm font-semibold text-primary underline-offset-4 hover:underline"
                  >
                    View <ArrowRight size={15} aria-hidden="true" />
                  </Link>
                </div>
                {items.length ? (
                  <ul className="divide-y pb-2">
                    {items.map((item) => (
                      <li key={item.id}>
                        <Link
                          href={href + "?record=" + item.id}
                          className="flex min-h-11 min-w-0 flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-sm py-2 text-sm hover:bg-primary-tint/40"
                        >
                          <span className="min-w-0 font-medium text-primary wrap-anywhere">
                            {item.name}
                          </span>
                          <span className="text-muted-foreground tabular-nums">
                            {item.detail}
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="pb-3 text-sm text-muted-foreground">{empty}</p>
                )}
              </section>
            ))}
          </section>

          <section aria-labelledby="snapshot-title" className="workspace-panel">
            <header className="workspace-panel-header">
              <h2 id="snapshot-title" className="card-title">
                Wedding summary
              </h2>
            </header>
            <ul className="divide-y">
              {metrics.map(({ label, value, detail, href, icon: Icon }) => (
                <li key={label}>
                  <Link
                    href={href}
                    className="grid min-h-14 grid-cols-[auto_minmax(0,1fr)_minmax(0,auto)] items-center gap-2 rounded-sm px-(--workspace-inset) py-2.5 hover:bg-primary-tint/40"
                  >
                    <Icon
                      size={17}
                      className="text-primary"
                      aria-hidden="true"
                    />
                    <span className="min-w-0 wrap-anywhere">
                      <span className="block text-sm font-semibold">
                        {label}
                      </span>
                      <span className="block text-xs text-muted-foreground">
                        {detail}
                      </span>
                    </span>
                    <span className="min-w-0 text-end text-base font-semibold text-primary tabular-nums wrap-anywhere">
                      {value}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>
    </WorkspaceShell>
  );
}
