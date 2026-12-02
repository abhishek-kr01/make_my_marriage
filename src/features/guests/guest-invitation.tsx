"use client";

import { notify } from "@/components/notifications";
import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { CalendarDays, Heart, MapPin } from "lucide-react";
import { BrandMark } from "@/components/brand-mark";
import { SkipLink } from "@/components/skip-link";
import { accountInputClass } from "@/features/auth/auth-fields";
import {
  organizerRequest,
  primary,
  secondary,
} from "@/features/organizers/organizer-client";
import type {
  GuestInvitationView as Invitation,
  PublicRSVP,
} from "@/shared/contracts/guests";
import { displayWeddingDate } from "@/shared/contracts/wedding-date";
import { zonedTime } from "@/features/planning/planning-display";
import { StreamPlayer } from "@/features/websites/stream-player";
import { WeddingWebsiteView } from "@/features/websites/wedding-website-view";
import type { PublicWebsite } from "@/shared/contracts/websites";

const unavailableWebsite =
  "The wedding website is unavailable. You can still view your invitation.";

async function loadWebsite(token: string) {
  const { data } = await organizerRequest<{ data: PublicWebsite }>(
    "/api/v1/public/invitations/website",
    "POST",
    { token },
  );
  let heroUrl: string | undefined;
  if (data.heroUrl) {
    try {
      const image = await fetch("/api/v1/public/invitations/website/cover", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
        signal: AbortSignal.timeout(10_000),
      });
      if (image.ok) heroUrl = URL.createObjectURL(await image.blob());
    } catch {
      /* The invitation website can render without a cover. */
    }
  }
  return { ...data, heroUrl };
}

export function GuestInvitation({ credential }: { credential?: string }) {
  const [state, setState] = useState<{ data: Invitation; token: string }>();
  const [problem, setProblem] = useState("");
  const [pending, setPending] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [response, setResponse] = useState<"ACCEPTED" | "DECLINED">("ACCEPTED");
  const [count, setCount] = useState(0);
  const [editing, setEditing] = useState(false);
  const [website, setWebsite] = useState<PublicWebsite>();
  const [loadingWebsite, setLoadingWebsite] = useState(false);
  const [websiteProblem, setWebsiteProblem] = useState("");
  const coverObjectUrl = website?.heroUrl;
  useEffect(
    () => () => {
      if (coverObjectUrl?.startsWith("blob:"))
        URL.revokeObjectURL(coverObjectUrl);
    },
    [coverObjectUrl],
  );
  useEffect(() => {
    let open = true;
    const token =
      credential ??
      new URLSearchParams(window.location.hash.slice(1)).get("token") ??
      "";
    void organizerRequest<{ data: Invitation }>(
      "/api/v1/public/invitations/preview",
      "POST",
      { token },
    ).then(
      ({ data }) => {
        if (open) {
          setState({ data, token });
          setResponse(
            data.rsvp.status === "DECLINED" ? "DECLINED" : "ACCEPTED",
          );
          setCount(data.rsvp.additionalGuests);
          if (
            data.website &&
            new URLSearchParams(window.location.search).get("view") ===
              "website"
          ) {
            setLoadingWebsite(true);
            void loadWebsite(token)
              .then(
                (site) => {
                  if (open) setWebsite(site);
                  else if (site.heroUrl) URL.revokeObjectURL(site.heroUrl);
                },
                () => {
                  if (open) setWebsiteProblem(unavailableWebsite);
                },
              )
              .finally(() => {
                if (open) setLoadingWebsite(false);
              });
          }
        }
      },
      () => {
        if (open)
          setProblem(
            "This invitation is unavailable. Ask your organizer for the latest link.",
          );
      },
    );
    return () => {
      open = false;
    };
  }, [credential, attempt]);
  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!state) return;
    const form = new FormData(event.currentTarget);
    setPending(true);
    setProblem("");

    try {
      const { data } = await organizerRequest<{ data: PublicRSVP }>(
        "/api/v1/public/invitations/respond",
        "POST",
        {
          token: state.token,
          status: response,
          additionalGuests: response === "ACCEPTED" ? count : 0,
          expectedRevision: state.data.rsvp.revision,
          ...(String(form.get("message") ?? "").trim()
            ? { message: String(form.get("message")).trim() }
            : {}),
        },
      );
      setState({ ...state, data: { ...state.data, rsvp: data } });
      notify("Your RSVP has been saved.");
      setEditing(false);
      requestAnimationFrame(goToRsvp);
    } catch (error) {
      setProblem(
        error instanceof Error
          ? error.message
          : "Unable to save your response.",
      );
    } finally {
      setPending(false);
    }
  }
  async function optOut() {
    if (!state) return;
    setPending(true);
    setProblem("");

    try {
      await organizerRequest("/api/v1/public/invitations/opt-out", "POST", {
        token: state.token,
      });
      const { data } = await organizerRequest<{ data: Invitation }>(
        "/api/v1/public/invitations/preview",
        "POST",
        { token: state.token },
      );
      setState({ ...state, data });
      notify("You’re opted out of future RSVP reminders.");
    } catch (error) {
      setProblem(
        error instanceof Error
          ? error.message
          : "Unable to save your preference.",
      );
    } finally {
      setPending(false);
    }
  }
  function reload() {
    setState(undefined);
    setAttempt(attempt + 1);
    setProblem("");

    setEditing(false);
  }
  function goToRsvp() {
    document.getElementById("rsvp-heading")?.focus({ preventScroll: true });
    document.getElementById("rsvp")?.scrollIntoView();
  }
  async function openWebsite() {
    if (!state) return;
    setLoadingWebsite(true);
    setWebsiteProblem("");
    try {
      setWebsite(await loadWebsite(state.token));
      window.scrollTo(0, 0);
    } catch {
      setWebsiteProblem(unavailableWebsite);
    } finally {
      setLoadingWebsite(false);
    }
  }
  if (website)
    return (
      <main>
        <WeddingWebsiteView
          site={website}
          rsvpAction={
            <button
              className={secondary}
              onClick={() => {
                setWebsite(undefined);
                requestAnimationFrame(goToRsvp);
              }}
            >
              Return to your RSVP
            </button>
          }
        >
          <button className={secondary} onClick={() => setWebsite(undefined)}>
            Back to invitation
          </button>
        </WeddingWebsiteView>
      </main>
    );
  if (!state)
    return (
      <main className="mx-auto max-w-md space-y-4 px-5 py-20 text-center">
        <BrandMark className="mx-auto size-10 text-primary" />
        {problem ? (
          <>
            <h1 className="page-title">Invitation unavailable</h1>
            <p role="alert">{problem}</p>
            <button className={secondary} onClick={reload}>
              Try again
            </button>
          </>
        ) : (
          <p role="status">Loading your invitation…</p>
        )}
      </main>
    );
  const invitation = state.data;
  const hasResponse = invitation.rsvp.status !== "PENDING";
  const deadline = invitation.rsvpDeadlineAt
    ? new Intl.DateTimeFormat("en-IN", {
        dateStyle: "long",
        timeStyle: "short",
        timeZone: invitation.timezone,
      }).format(new Date(invitation.rsvpDeadlineAt))
    : null;
  return (
    <div className="min-h-dvh bg-background">
      <SkipLink
        onClick={(event) => {
          event.preventDefault();
          const main = document.getElementById("main-content");
          main?.focus({ preventScroll: true });
          main?.scrollIntoView();
        }}
      />
      <header className="sticky top-0 z-10 border-b bg-card">
        <div className="invitation-container flex min-h-16 items-center justify-between gap-3 py-2">
          <span className="flex min-w-0 items-center gap-3 font-semibold">
            <BrandMark className="size-8 shrink-0 text-primary" />
            <span className="wrap-anywhere">
              {invitation.couple.partnerOneName} &amp;{" "}
              {invitation.couple.partnerTwoName}
            </span>
          </span>
          <button
            type="button"
            onClick={goToRsvp}
            className={secondary + " shrink-0"}
          >
            {hasResponse || !invitation.canRespond ? "View RSVP" : "RSVP"}
          </button>
        </div>
      </header>
      <main
        id="main-content"
        tabIndex={-1}
        className="invitation-container scroll-mt-24 space-y-5 py-4 sm:space-y-8 sm:py-8"
      >
        <section
          aria-labelledby="invitation-title"
          className="rounded-t-[2.5rem] rounded-b-xl border border-primary/15 bg-linear-to-b from-primary-tint to-card p-2.5 sm:rounded-t-[4rem] sm:p-4"
        >
          <div className="space-y-3 rounded-t-[2rem] rounded-b-lg border border-accent/55 px-4 py-5 text-center sm:rounded-t-[3.25rem] sm:px-8 sm:py-8">
            <Heart
              size={23}
              aria-hidden="true"
              className="mx-auto text-primary"
            />
            <h1
              id="invitation-title"
              className="public-title mx-auto max-w-[26ch] text-balance"
            >
              {invitation.weddingTitle}
            </h1>
            {invitation.weddingDate && (
              <time
                dateTime={invitation.weddingDate}
                className="block font-medium text-primary"
              >
                {displayWeddingDate(invitation.weddingDate)}
              </time>
            )}
            <p className="break-words font-semibold">
              Dear {invitation.recipientName},
            </p>
            {invitation.invitationMessage && (
              <p className="public-lead mx-auto break-words whitespace-pre-wrap">
                {invitation.invitationMessage}
              </p>
            )}
            {deadline && (
              <p className="text-sm text-muted-foreground">
                RSVP by {deadline} ({invitation.timezone})
              </p>
            )}
            <div className="flex flex-wrap justify-center gap-2">
              <button type="button" className={primary} onClick={goToRsvp}>
                {hasResponse || !invitation.canRespond
                  ? "View your RSVP"
                  : "RSVP for your group"}
              </button>
              {invitation.website && (
                <button
                  type="button"
                  className={secondary}
                  disabled={loadingWebsite}
                  onClick={() => void openWebsite()}
                >
                  {loadingWebsite ? "Opening website…" : "View wedding website"}
                </button>
              )}
            </div>
            {websiteProblem && (
              <p role="alert" className="text-sm text-destructive">
                {websiteProblem}
              </p>
            )}
          </div>
        </section>
        <div className="grid items-start gap-5 md:gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
          <section
            aria-labelledby="events-heading"
            className="min-w-0 space-y-3"
          >
            <h2 id="events-heading" className="section-title">
              Your invited events
            </h2>
            <ol className="grid gap-2 md:max-lg:grid-cols-2">
              {invitation.events.map((event) => (
                <li
                  key={event.id}
                  className="min-w-0 space-y-2 rounded-lg border border-s-primary/40 border-s-2 bg-card px-4 py-3 sm:p-4"
                >
                  <h3 className="card-title font-editorial">{event.name}</h3>
                  <p className="flex items-start gap-2 text-sm">
                    <CalendarDays
                      size={17}
                      className="shrink-0 text-primary"
                      aria-hidden="true"
                    />
                    {event.localStartDate &&
                      displayWeddingDate(event.localStartDate)}
                    {event.localEndDate &&
                      event.localEndDate !== event.localStartDate &&
                      " – " + displayWeddingDate(event.localEndDate)}
                    {event.startsAt &&
                      " · " + zonedTime(event.startsAt, invitation.timezone)}
                    {event.endsAt &&
                      " – " + zonedTime(event.endsAt, invitation.timezone)}
                  </p>
                  {event.location && (
                    <p className="flex items-start gap-2 break-words text-sm">
                      <MapPin
                        size={17}
                        className="shrink-0 text-primary"
                        aria-hidden="true"
                      />
                      {[
                        event.location.venueName,
                        event.location.addressLine1,
                        event.location.city,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  )}
                  {event.dressCode && (
                    <p className="break-words text-sm">
                      Dress code · {event.dressCode}
                    </p>
                  )}
                  {event.description && (
                    <p className="break-words text-sm">{event.description}</p>
                  )}
                  {event.location?.mapsUrl && (
                    <a
                      href={event.location.mapsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-11 items-center text-sm font-semibold text-primary underline"
                    >
                      External directions
                    </a>
                  )}
                </li>
              ))}
            </ol>
          </section>
          <section
            id="rsvp"
            aria-labelledby="rsvp-heading"
            className="min-w-0 scroll-mt-28 space-y-4 rounded-xl border border-primary/15 bg-card p-4 sm:p-6"
          >
            <h2 id="rsvp-heading" tabIndex={-1} className="section-title">
              RSVP
            </h2>
            <p className="text-sm text-muted-foreground">
              Your response applies to all events on this invitation.
            </p>
            {problem && (
              <div className="space-y-2">
                <p role="alert" className="text-destructive">
                  {problem}
                </p>
                <button className={secondary} onClick={reload}>
                  Reload invitation
                </button>
              </div>
            )}
            {invitation.rsvp.status !== "PENDING" && !editing && (
              <div className="space-y-3 rounded-lg border border-primary/15 bg-primary-tint/50 p-3.5">
                <p role="status" className="font-semibold text-primary">
                  {invitation.rsvp.status === "ACCEPTED"
                    ? "Accepted · " +
                      invitation.rsvp.confirmedAttendees +
                      " attending"
                    : "Declined"}
                </p>
                {invitation.rsvp.message && (
                  <p className="break-words">{invitation.rsvp.message}</p>
                )}
                {invitation.canRespond && (
                  <button
                    type="button"
                    className={secondary}
                    onClick={() => {
                      setEditing(true);
                      requestAnimationFrame(() =>
                        document
                          .querySelector<HTMLInputElement>(
                            '#rsvp input[name="response"]:checked',
                          )
                          ?.focus(),
                      );
                    }}
                  >
                    Edit RSVP
                  </button>
                )}
              </div>
            )}
            {!invitation.canRespond ? (
              <p className="rounded-md border p-3">
                The RSVP deadline has passed. Contact your organizer if your
                plans change.
              </p>
            ) : (
              (editing || invitation.rsvp.status === "PENDING") && (
                <form onSubmit={send} aria-busy={pending} className="space-y-4">
                  <fieldset className="space-y-2">
                    <legend className="font-semibold">Response</legend>
                    <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,8rem),1fr))] gap-2">
                      {(["ACCEPTED", "DECLINED"] as const).map((value) => (
                        <label
                          key={value}
                          className="flex min-h-11 cursor-pointer items-center gap-2 rounded-md border px-3 py-2 transition-colors has-checked:border-primary/40 has-checked:bg-primary-tint/60"
                        >
                          <input
                            type="radio"
                            name="response"
                            className="accent-primary"
                            checked={value === response}
                            onChange={() => setResponse(value)}
                          />
                          {value === "ACCEPTED" ? "Attending" : "Declining"}
                        </label>
                      ))}
                    </div>
                  </fieldset>
                  {response === "ACCEPTED" && (
                    <label className="block text-sm font-semibold">
                      Additional guests
                      <select
                        className={accountInputClass}
                        value={count}
                        onChange={(event) =>
                          setCount(Number(event.target.value))
                        }
                      >
                        {Array.from(
                          { length: invitation.maxAdditionalGuests + 1 },
                          (_, number) => (
                            <option key={number}>{number}</option>
                          ),
                        )}
                      </select>
                    </label>
                  )}
                  <p className="text-sm font-semibold">
                    Total attendees · {response === "ACCEPTED" ? 1 + count : 0}
                  </p>
                  <label className="block text-sm font-semibold">
                    Optional message
                    <textarea
                      name="message"
                      rows={3}
                      className={accountInputClass}
                      maxLength={1000}
                      defaultValue={invitation.rsvp.message}
                    />
                  </label>
                  <div className="flex flex-wrap gap-2">
                    <button
                      className={primary + " w-full sm:w-auto"}
                      disabled={pending}
                    >
                      {pending ? "Saving…" : "Confirm RSVP"}
                    </button>
                    {editing && (
                      <button
                        type="button"
                        className={secondary}
                        onClick={() => setEditing(false)}
                      >
                        Back
                      </button>
                    )}
                  </div>
                </form>
              )
            )}
            <div className="border-t pt-3">
              {invitation.remindersOptedOut ? (
                <p className="text-sm text-muted-foreground">
                  RSVP reminders are turned off.
                </p>
              ) : (
                <button
                  type="button"
                  disabled={pending}
                  className={secondary}
                  onClick={() => void optOut()}
                >
                  Opt out of reminders
                </button>
              )}
            </div>
          </section>
        </div>
      </main>
      {invitation.livestreams.length > 0 && (
        <section
          aria-label="Livestream and recordings"
          className="invitation-container space-y-4 pb-9"
        >
          <h2 className="section-title">Livestream &amp; recordings</h2>
          <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
            {invitation.livestreams.map((stream) => (
              <StreamPlayer
                key={stream.eventId}
                stream={stream}
                timezone={invitation.timezone}
              />
            ))}
          </div>
        </section>
      )}
      <footer className="border-t p-6 text-center text-sm text-muted-foreground">
        <Link href="/" className="text-primary hover:underline">
          Make My Marriage
        </Link>
      </footer>
    </div>
  );
}
