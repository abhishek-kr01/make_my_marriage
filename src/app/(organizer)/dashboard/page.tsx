import { redirect } from "next/navigation";
import Link from "next/link";
import {
  CalendarDays,
  CheckSquare,
  Heart,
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
      <div className="space-y-6">
        <div className="space-y-1">
          <p className="text-sm font-medium text-muted-foreground">
            {displayWeddingDate(today)}
          </p>
          <h1 className="break-words font-editorial text-4xl sm:text-5xl">
            Welcome, {firstName}.
          </h1>
          <p className="text-muted-foreground">
            Here’s what’s happening in your wedding workspace.
          </p>
        </div>
        <section
          aria-labelledby="wedding-title"
          className="flex flex-wrap items-start gap-4 rounded-xl border bg-card p-5 sm:p-6"
        >
          <span className="rounded-lg bg-primary-tint p-3 text-primary">
            <Heart size={23} aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1 space-y-2">
            <p className="break-words text-sm font-medium text-primary">
              {wedding.couple.partnerOneName} &amp;{" "}
              {wedding.couple.partnerTwoName}{" "}
              <span className="ml-1 inline-block rounded-full bg-primary-tint px-2 py-1 text-xs">
                {access.membership.role === "ADMIN" ? "Admin" : "Manager"}
              </span>
            </p>
            <h2
              id="wedding-title"
              className="break-words font-editorial text-3xl"
            >
              {wedding.title}
            </h2>
            <p className="break-words text-sm text-muted-foreground">
              {wedding.status === "COMPLETED" ? "Wedding completed · " : ""}
              {wedding.weddingDate
                ? displayWeddingDate(wedding.weddingDate)
                : "Wedding date not set yet"}
              {wedding.location?.city ? " · " + wedding.location.city : ""}
              {days !== null && days > 0 && wedding.status === "PLANNING"
                ? " · " + days + (days === 1 ? " day to go" : " days to go")
                : ""}
              {days === 0 && wedding.status === "PLANNING" ? " · Today" : ""}
            </p>
            {!wedding.weddingDate && (
              <p className="text-sm text-muted-foreground">
                Add your wedding date whenever you’re ready.
              </p>
            )}
            <WeddingDateForm date={wedding.weddingDate} />
          </div>
        </section>
        <div
          aria-label="Wedding summary"
          className="grid grid-cols-2 gap-3 md:grid-cols-3 2xl:grid-cols-5"
        >
          {metrics.map(({ label, value, detail, icon: Icon }) => (
            <section
              key={label}
              className="min-w-0 space-y-2 rounded-xl border bg-card p-3 sm:p-5"
            >
              <Icon size={19} className="text-primary" aria-hidden="true" />
              <h2 className="text-sm font-medium text-muted-foreground">
                {label}
              </h2>
              <p className="break-words text-lg font-semibold tabular-nums sm:text-2xl">
                {value}
              </p>
              <p className="text-xs text-muted-foreground">{detail}</p>
            </section>
          ))}
        </div>
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {sections.map(({ title, empty, icon: Icon, items, href }) => (
            <section
              key={title}
              className="min-w-0 space-y-4 rounded-xl border bg-card p-5"
            >
              <h2 className="flex items-center gap-2 font-semibold">
                <Icon size={19} className="text-primary" aria-hidden="true" />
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
