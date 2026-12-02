import Link from "next/link";
import { SkipLink } from "@/components/skip-link";
import { publicMetadata } from "@/lib/site-metadata";
import { HomeBrand } from "./home-brand";
import { HomeHeader } from "./home-header";
import { HomeNavigation } from "./home-navigation";
import { HomeGuestOnly, HomePlanningLink, HomeSession } from "./home-session";
import { HomeFooter, HomepageSections } from "./homepage-sections";

export const metadata = publicMetadata({ path: "/" });

const checklist = { completed: 28, total: 42 };
const checklistPercent = Math.round(
  (checklist.completed / checklist.total) * 100,
);

const summary = [
  { label: "Guests confirmed", value: "248" },
  { label: "Total expenses", value: "₹4,85,000" },
  {
    label: "Tasks completed",
    value: `${checklist.completed}/${checklist.total}`,
  },
  { label: "Wedding events", value: "6" },
];

const events = [
  {
    name: "Mehendi",
    dateTime: "2027-01-12T11:00:00+05:30",
    label: "12 Jan, 11:00 AM",
  },
  {
    name: "Haldi",
    dateTime: "2027-01-13T10:00:00+05:30",
    label: "13 Jan, 10:00 AM",
  },
  {
    name: "Sangeet",
    dateTime: "2027-01-13T18:00:00+05:30",
    label: "13 Jan, 6:00 PM",
  },
  {
    name: "Wedding ceremony",
    dateTime: "2027-01-14T19:00:00+05:30",
    label: "14 Jan, 7:00 PM",
  },
];

const priorityTasks = [
  { name: "Finalize catering menu", owner: "Meera" },
  { name: "Send digital invitations", owner: "Aarav" },
];

const guestResponses = [
  { label: "Accepted", count: 126 },
  { label: "Pending", count: 34 },
  { label: "Declined", count: 18 },
];

export default function HomePage() {
  return (
    <HomeSession>
      <SkipLink target="top" />
      <HomeHeader>
        <div className="public-container flex min-h-16 flex-wrap items-center justify-between gap-x-2 md:min-h-18 md:gap-x-3">
          <HomeBrand />
          <HomeNavigation />
        </div>
      </HomeHeader>

      <main id="top" tabIndex={-1} className="wrap-anywhere">
        <section
          aria-labelledby="home-heading"
          className="public-container flex flex-col items-center gap-4 pt-12 pb-8 text-center md:gap-5 md:pt-18 md:pb-10"
        >
          <p className="text-sm font-medium text-primary">
            Plan together. Celebrate together.
          </p>
          <h1 id="home-heading" className="hero-title font-medium text-balance">
            Your wedding.{" "}
            <em className="block text-primary">Everything in place.</em>
          </h1>
          <p className="public-lead text-pretty text-muted-foreground">
            From the first checklist to the final memory, bring your wedding
            plans, your people and every little detail together in one
            workspace.
          </p>
          <div className="flex w-full flex-col gap-2 pt-1 sm:w-auto sm:flex-row sm:gap-4">
            <HomePlanningLink className="inline-flex min-h-12 items-center justify-center rounded-md bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-hover" />
            <a
              href="#sample-wedding"
              className="inline-flex min-h-12 items-center justify-center rounded-md border bg-card px-6 py-3 text-sm font-semibold text-foreground transition-colors hover:bg-secondary"
            >
              See a sample wedding
            </a>
          </div>
          <HomeGuestOnly>
            <p className="text-sm text-muted-foreground">
              Already have an account?{" "}
              <Link
                href="/login"
                className="rounded font-semibold text-primary underline"
              >
                Sign in
              </Link>
            </p>
          </HomeGuestOnly>
        </section>

        <section
          id="sample-wedding"
          tabIndex={-1}
          aria-labelledby="sample-heading"
          className="public-container public-wide pb-12 md:pb-16"
        >
          <div className="rounded-[1.25rem] bg-secondary p-2.5 md:p-5 lg:p-6">
            <div className="overflow-hidden rounded-lg border bg-card shadow-sm sm:rounded-xl">
              <div className="hidden flex-wrap items-center justify-between gap-2 border-b px-6 py-3 md:flex">
                <p className="flex items-center gap-3 text-sm font-medium text-muted-foreground">
                  <span
                    aria-hidden="true"
                    className="hidden gap-1.5 sm:inline-flex"
                  >
                    <span className="size-2 rounded-full bg-border" />
                    <span className="size-2 rounded-full bg-border" />
                    <span className="size-2 rounded-full bg-border" />
                  </span>
                  Sample wedding workspace · Aarav &amp; Meera
                </p>
                <div
                  role="img"
                  aria-label="Four sample organizers"
                  className="flex items-center gap-2"
                >
                  <span
                    aria-hidden="true"
                    className="mr-1 rounded-full bg-primary-tint px-3 py-1 text-xs font-medium text-primary-hover"
                  >
                    48 days to go
                  </span>
                  {["AK", "MS", "RK", "PS"].map((initials, index) => (
                    <span
                      key={initials}
                      aria-hidden="true"
                      className={`grid size-8 place-items-center rounded-full text-xs font-semibold ${index === 0 ? "bg-primary text-primary-foreground" : "bg-secondary/65 text-foreground"}`}
                    >
                      {initials}
                    </span>
                  ))}
                </div>
              </div>

              <div className="grid lg:grid-cols-[11rem_minmax(0,1fr)]">
                <aside
                  aria-label="Sample workspace sections"
                  className="hidden border-r bg-background p-4 lg:block"
                >
                  <div className="mb-4 rounded-lg border bg-card p-3 text-sm">
                    <p className="font-semibold">Aarav &amp; Meera</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Wedding workspace
                    </p>
                  </div>
                  <p className="rounded-md bg-primary/10 px-3 py-2 text-sm font-semibold text-primary">
                    Overview
                  </p>
                  <ul className="mt-2 space-y-1 text-sm text-muted-foreground">
                    {["Events", "Tasks", "Expenses", "Vendors", "Guests"].map(
                      (label) => (
                        <li key={label} className="px-3 py-2">
                          {label}
                        </li>
                      ),
                    )}
                  </ul>
                </aside>

                <div className="min-w-0 space-y-4 p-4 md:p-6">
                  <div className="flex flex-wrap items-end justify-between gap-2 border-b pb-3 md:border-0 md:pb-0">
                    <div>
                      <p className="mb-1 text-xs text-muted-foreground md:hidden">
                        Sample wedding workspace
                      </p>
                      <h2
                        id="sample-heading"
                        aria-label="Aarav & Meera"
                        className="text-xl leading-tight font-semibold tracking-tight md:font-editorial md:text-[1.75rem] md:font-medium"
                      >
                        <span className="md:hidden">Aarav &amp; Meera</span>
                        <span className="hidden md:inline">
                          Your wedding, at a glance.
                        </span>
                      </h2>
                      <p className="mt-1 hidden text-sm text-muted-foreground md:block">
                        <time dateTime="2027-01-14">14 January 2027</time> ·
                        Udaipur, Rajasthan
                      </p>
                    </div>
                    <p className="rounded-full bg-primary-tint px-2.5 py-1 text-xs font-medium text-primary-hover md:hidden">
                      48 days to go
                    </p>
                    <div className="hidden text-right text-xs text-muted-foreground lg:block">
                      <p>Preparation progress</p>
                      <p className="mt-1 font-medium text-primary">
                        {checklistPercent}% of tasks completed
                      </p>
                    </div>
                  </div>

                  <div className="grid items-start gap-4">
                    <div className="@container min-w-0 space-y-4">
                      <dl className="grid grid-cols-2 gap-2 md:gap-4 @min-[37rem]:grid-cols-4">
                        {summary.map(({ label, value }) => (
                          <div
                            key={label}
                            className="flex min-w-0 flex-col justify-between gap-1 rounded-lg border bg-background p-2.5 md:p-3.5"
                          >
                            <dt className="text-sm text-muted-foreground">
                              {label}
                            </dt>
                            <dd className="text-lg font-semibold tracking-tight tabular-nums min-[375px]:text-xl md:font-editorial md:text-2xl md:font-medium">
                              {value}
                            </dd>
                          </div>
                        ))}
                      </dl>

                      <div className="rounded-md border bg-background px-3.5 py-3">
                        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                          <label
                            htmlFor="sample-checklist"
                            className="text-sm font-semibold"
                          >
                            <span className="md:hidden">
                              {checklistPercent}% of tasks completed
                            </span>
                            <span className="hidden md:inline">
                              Overall checklist progress
                            </span>
                          </label>
                          <span className="text-sm font-medium tabular-nums text-primary">
                            {checklist.completed}/{checklist.total}
                          </span>
                        </div>
                        <progress
                          id="sample-checklist"
                          className="mt-2 block h-2 w-full appearance-none overflow-hidden rounded-full bg-secondary accent-primary [&::-moz-progress-bar]:rounded-full [&::-moz-progress-bar]:bg-primary [&::-webkit-progress-bar]:bg-secondary [&::-webkit-progress-value]:rounded-full [&::-webkit-progress-value]:bg-primary"
                          value={checklist.completed}
                          max={checklist.total}
                        />
                      </div>
                    </div>

                    <div className="grid min-w-0 items-start gap-3 md:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
                      <div className="min-w-0 rounded-md border bg-background px-3.5 pt-3.5 pb-1">
                        <h3 className="text-sm font-semibold">
                          Upcoming events
                        </h3>
                        <ul className="mt-1 divide-y divide-border">
                          {events.map(({ name, dateTime, label }) => (
                            <li
                              key={name}
                              className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 py-2.5 text-sm"
                            >
                              <span className="font-medium">{name}</span>
                              <time
                                dateTime={dateTime}
                                className="text-muted-foreground tabular-nums"
                              >
                                {label}
                              </time>
                            </li>
                          ))}
                        </ul>
                      </div>

                      <div className="grid min-w-0 gap-3">
                        <div className="rounded-md border bg-background p-3.5">
                          <h3 className="text-sm font-semibold">
                            Priority tasks
                          </h3>
                          <ul className="mt-2.5 space-y-2.5">
                            {priorityTasks.map(({ name, owner }) => (
                              <li
                                key={name}
                                className="flex items-start justify-between gap-2 text-sm"
                              >
                                <span>{name}</span>
                                <span className="shrink-0 text-muted-foreground">
                                  {owner}
                                </span>
                              </li>
                            ))}
                          </ul>
                        </div>

                        <div className="rounded-md border bg-background p-3.5">
                          <h3 className="text-sm font-semibold">
                            Guest responses
                          </h3>
                          <p className="mt-0.5 text-sm text-muted-foreground">
                            By invitation group
                          </p>
                          <dl className="mt-2.5 grid grid-cols-3 gap-1 text-sm">
                            {guestResponses.map(({ label, count }) => (
                              <div key={label}>
                                <dt className="text-muted-foreground">
                                  {label}
                                </dt>
                                <dd className="font-semibold tabular-nums">
                                  {count}
                                </dd>
                              </div>
                            ))}
                          </dl>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
        <HomepageSections />
      </main>
      <HomeFooter />
    </HomeSession>
  );
}
