"use client";

import { WorkspacePageHeader } from "@/features/weddings/workspace-page-header";
import { useState } from "react";
import Link from "next/link";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import {
  organizerRequest,
  secondary,
} from "@/features/organizers/organizer-client";
import type { CalendarItem } from "@/shared/contracts/planning";
import { displayWeddingDate } from "@/shared/contracts/wedding-date";
import {
  monthRange,
  offsetDate,
  titleCase,
  zonedTime,
} from "./planning-display";

const weekdays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const monthLabel = new Intl.DateTimeFormat("en-IN", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

export function WeddingCalendar({
  initial,
  today,
  timezone,
}: {
  initial: CalendarItem[];
  today: string;
  timezone: string;
}) {
  const [month, setMonth] = useState(today.slice(0, 7));
  const [day, setDay] = useState(today);
  const [items, setItems] = useState(initial);
  const [filter, setFilter] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const { from, to } = monthRange(month);
  const first = new Date(from + "T00:00:00Z");
  const lead = (first.getUTCDay() + 6) % 7;
  const days = Array.from(
    { length: Math.ceil((Number(to.slice(-2)) + lead) / 7) * 7 },
    (_, index) => offsetDate(from, index - lead),
  );
  const on = (date: string) =>
    items.filter(
      (item) =>
        (!filter || item.kind === filter) &&
        item.localStartDate <= date &&
        (item.localEndDate ?? item.localStartDate) >= date,
    );
  async function show(newDay: string) {
    const target = newDay.slice(0, 7);
    setDay(newDay);
    if (month === target && !error) return;
    setMonth(target);
    setPending(true);
    setError("");
    const { from, to } = monthRange(target);
    try {
      const result = await organizerRequest<{
        data: { items: CalendarItem[] };
      }>("/api/v1/calendar?from=" + from + "&to=" + to);
      setItems(result.data.items);
    } catch (failure) {
      setItems([]);
      setError(
        failure instanceof Error
          ? failure.message
          : "Unable to load this month.",
      );
    } finally {
      setPending(false);
    }
  }
  const sideDays = Array.from({ length: 7 }, (_, index) =>
    offsetDate(day, index - 3),
  );
  return (
    <div className="workspace-page">
      <WorkspacePageHeader title="Wedding calendar" description={timezone} />
      <section className="@container rounded-xl border bg-card">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b p-4">
          <h2 className="font-editorial text-2xl">
            {monthLabel.format(first)}
          </h2>
          <div className="min-w-0 max-w-full flex flex-wrap gap-2">
            <button
              type="button"
              aria-label="Previous month"
              className={secondary}
              disabled={pending}
              onClick={() => void show(offsetDate(from, 0, -1))}
            >
              <ChevronLeft size={16} />
            </button>
            <button
              type="button"
              className={secondary}
              disabled={pending}
              onClick={() => void show(today)}
            >
              Today
            </button>
            <button
              type="button"
              aria-label="Next month"
              className={secondary}
              disabled={pending}
              onClick={() => void show(offsetDate(from, 0, 1))}
            >
              <ChevronRight size={16} />
            </button>
            <label className="sr-only" htmlFor="calendar-kind">
              Calendar filter
            </label>
            <select
              id="calendar-kind"
              className="field-control max-w-full rounded-md border bg-card px-3"
              value={filter}
              onChange={(event) => setFilter(event.target.value)}
            >
              <option value="">Events and tasks</option>
              <option value="EVENT">Events only</option>
              <option value="TASK">Tasks only</option>
            </select>
          </div>
        </div>
        {pending ? (
          <p role="status" className="p-5">
            Loading calendar…
          </p>
        ) : error ? (
          <div className="space-y-3 p-5">
            <p role="alert" className="text-destructive">
              {error}
            </p>
            <button className={secondary} onClick={() => void show(day)}>
              Retry
            </button>
          </div>
        ) : (
          <div className="@min-[70rem]:grid @min-[70rem]:grid-cols-[minmax(0,1fr)_minmax(16rem,20rem)]">
            <div className="min-w-0">
              <div className="hidden grid-cols-7 divide-x md:grid">
                {weekdays.map((name) => (
                  <p
                    key={name}
                    className="border-b p-2 text-center text-sm text-muted-foreground"
                  >
                    {name}
                  </p>
                ))}
                {days.map((date) => (
                  <button
                    key={date}
                    type="button"
                    onClick={() => void show(date)}
                    aria-label={displayWeddingDate(date)}
                    aria-pressed={date === day}
                    className={
                      "flex min-h-24 min-w-0 flex-col items-stretch gap-1 border-b p-2 text-left hover:bg-primary-tint " +
                      (date === day
                        ? "bg-primary-tint "
                        : date < from || date > to
                          ? "bg-background "
                          : "")
                    }
                  >
                    <span className="block text-sm font-semibold">
                      {Number(date.slice(-2))}
                    </span>
                    {on(date)
                      .slice(0, 2)
                      .map((item) => (
                        <span
                          key={item.kind + item.id}
                          className="line-clamp-2 rounded bg-secondary px-1.5 py-0.5 text-xs wrap-anywhere"
                        >
                          {item.title}
                        </span>
                      ))}
                    {on(date).length > 2 && (
                      <span className="text-xs">
                        +{on(date).length - 2} more
                      </span>
                    )}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-7 gap-1 border-b p-2 md:hidden">
                {sideDays.map((date) => (
                  <button
                    key={date}
                    type="button"
                    aria-label={displayWeddingDate(date)}
                    aria-pressed={date === day}
                    onClick={() => void show(date)}
                    className={
                      "min-h-12 min-w-0 rounded-md text-xs " +
                      (date === day
                        ? "bg-primary text-primary-foreground"
                        : "hover:bg-primary-tint")
                    }
                  >
                    <span className="block">
                      {
                        weekdays[
                          (new Date(date + "T00:00:00Z").getUTCDay() + 6) % 7
                        ]
                      }
                    </span>
                    <strong>{Number(date.slice(-2))}</strong>
                  </button>
                ))}
              </div>
            </div>
            <div className="space-y-3 p-4 @min-[70rem]:border-l">
              <h3 className="card-title flex items-center gap-2">
                <CalendarDays size={18} aria-hidden="true" />
                {displayWeddingDate(day)}
              </h3>
              {on(day).length ? (
                <ul className="divide-y">
                  {on(day).map((item) => (
                    <li key={item.kind + item.id} className="py-2">
                      <Link
                        href={
                          (item.kind === "EVENT" ? "/events" : "/tasks") +
                          "?record=" +
                          item.id
                        }
                        className="break-words font-medium text-primary hover:underline"
                      >
                        {item.title}
                      </Link>
                      <p className="text-sm text-muted-foreground">
                        {item.kind === "EVENT" ? "Event" : "Task"} ·{" "}
                        {titleCase(item.status)}
                        {item.startsAt
                          ? " · " + zonedTime(item.startsAt, timezone)
                          : ""}
                      </p>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-muted-foreground">
                  No events or dated tasks for this day.
                </p>
              )}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
