"use client";

import Image from "next/image";
import { useState } from "react";

export function RsvpPreview() {
  const [attendance, setAttendance] = useState("accept");
  const [additional, setAdditional] = useState(2);
  const [feedback, setFeedback] = useState("");

  return (
    <form
      className="mx-auto w-full min-w-0 max-w-sm rounded-2xl border bg-secondary/75 p-3 sm:p-5"
      onSubmit={(event) => {
        event.preventDefault();
        const count = 1 + additional;
        setFeedback(
          attendance === "accept"
            ? `Sample response: ${count} ${count === 1 ? "attendee" : "attendees"} in total.`
            : "Sample response: unable to attend.",
        );
      }}
    >
      <div className="rounded-xl border bg-card p-4 sm:p-5">
        <div className="flex flex-wrap justify-between gap-2 border-b pb-3 text-xs font-medium">
          <p className="text-primary">Sample digital invitation</p>
          <p className="rounded-full bg-primary-tint px-2 py-0.5 text-primary-hover">
            No account required
          </p>
        </div>
        <div className="relative mt-3 aspect-[3/1] overflow-hidden rounded-md border bg-background">
          <Image
            src="/wedding-editorial/stationery.webp"
            alt=""
            fill
            sizes="(min-width: 640px) 300px, (min-width: 420px) 330px, 78vw"
            className="object-cover"
          />
        </div>
        <div className="mt-4 text-center">
          <p className="text-sm text-muted-foreground">
            Dear Rohan &amp; Priya,
          </p>
          <h3 className="mt-2 font-editorial text-3xl">Aarav &amp; Meera</h3>
          <p className="mt-2 text-sm/6 text-muted-foreground">
            14 January 2027 · 7:00 PM
            <br />
            Heritage Pavilion, Udaipur
          </p>
        </div>
        <fieldset className="mt-5 min-w-0">
          <legend className="mb-2 text-sm font-semibold">
            Will you attend?
          </legend>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,6rem),1fr))] gap-2">
            {["accept", "decline"].map((value) => (
              <label
                key={value}
                className="flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-md border px-2 text-sm has-checked:border-primary has-checked:bg-primary-tint"
              >
                <input
                  type="radio"
                  name="sample-attendance"
                  value={value}
                  checked={attendance === value}
                  className="accent-primary"
                  onChange={() => {
                    setAttendance(value);
                    setFeedback("");
                  }}
                />
                {value === "accept" ? "Accept" : "Decline"}
              </label>
            ))}
          </div>
        </fieldset>
        {attendance === "accept" && (
          <div
            role="group"
            aria-label="Additional guests"
            className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-background px-2 py-1.5 text-sm font-medium sm:px-3"
          >
            <span aria-hidden="true">Additional guests</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                aria-label="Remove an additional guest"
                disabled={additional === 0}
                onClick={() => {
                  setAdditional(additional - 1);
                  setFeedback("");
                }}
                className="grid size-[44px] cursor-pointer place-items-center rounded-md border bg-card text-lg text-primary disabled:cursor-default disabled:opacity-40"
              >
                −
              </button>
              <output className="min-w-4 text-center tabular-nums">
                {additional}
              </output>
              <button
                type="button"
                aria-label="Add an additional guest"
                disabled={additional === 2}
                onClick={() => {
                  setAdditional(additional + 1);
                  setFeedback("");
                }}
                className="grid size-[44px] cursor-pointer place-items-center rounded-md border bg-card text-lg text-primary disabled:cursor-default disabled:opacity-40"
              >
                +
              </button>
            </div>
          </div>
        )}
        <button
          type="submit"
          className="mt-5 min-h-11 w-full cursor-pointer rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary-hover"
        >
          Try sample RSVP
        </button>
        <p aria-live="polite" className="mt-3 text-sm/6 text-muted-foreground">
          {feedback || "This preview does not send a real RSVP."}
        </p>
      </div>
    </form>
  );
}
