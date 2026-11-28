"use client";
import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { CalendarDays, Heart, MapPin } from "lucide-react";
import { BrandMark } from "@/components/brand-mark";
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
  const [notice, setNotice] = useState("");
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
    setNotice("");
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
      setNotice("Your RSVP has been saved.");
      setEditing(false);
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
    setNotice("");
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
      setNotice("You’re opted out of future RSVP reminders.");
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
    setNotice("");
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
            <h1 className="font-editorial text-4xl">Invitation unavailable</h1>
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
  const deadline = invitation.rsvpDeadlineAt
    ? new Intl.DateTimeFormat("en-IN", {
        dateStyle: "long",
        timeStyle: "short",
        timeZone: invitation.timezone,
      }).format(new Date(invitation.rsvpDeadlineAt))
    : null;
  return (
    <div className="min-h-dvh bg-background">
      <header className="sticky top-0 z-10 border-b bg-card">
        <div className="mx-auto flex min-h-16 max-w-5xl items-center justify-between gap-4 px-5">
          <span className="flex min-w-0 items-center gap-3 font-semibold">
            <BrandMark className="size-8 shrink-0 text-primary" />
            <span className="break-words">
              {invitation.couple.partnerOneName} &amp;{" "}
              {invitation.couple.partnerTwoName}
            </span>
          </span>
          <button type="button" onClick={goToRsvp} className={secondary}>
            RSVP
          </button>
        </div>
      </header>
      <main className="mx-auto max-w-5xl space-y-6 px-4 py-6 sm:p-8">
        <div className="space-y-4 rounded-2xl border bg-card p-6 text-center sm:p-12">
          <Heart aria-hidden="true" className="mx-auto text-primary" />
          <h1 className="break-words font-editorial text-4xl sm:text-6xl">
            {invitation.weddingTitle}
          </h1>
          {invitation.weddingDate && (
            <p className="text-muted-foreground">
              {displayWeddingDate(invitation.weddingDate)}
            </p>
          )}
          <p className="break-words font-semibold">
            Dear {invitation.recipientName},
          </p>
          {invitation.invitationMessage && (
            <p className="mx-auto max-w-xl break-words whitespace-pre-wrap">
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
              RSVP for your group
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
        <section aria-labelledby="events-heading" className="space-y-4">
          <h2 id="events-heading" className="font-editorial text-3xl">
            Your invited events
          </h2>
          <div className="grid gap-4 md:grid-cols-2">
            {invitation.events.map((event) => (
              <article
                key={event.id}
                className="min-w-0 space-y-2 rounded-xl border bg-card p-5"
              >
                <h3 className="break-words font-editorial text-2xl">
                  {event.name}
                </h3>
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
              </article>
            ))}
          </div>
        </section>
        <section
          id="rsvp"
          aria-labelledby="rsvp-heading"
          className="scroll-mt-22 space-y-4 rounded-xl border bg-card p-5 sm:p-8"
        >
          <h2
            id="rsvp-heading"
            tabIndex={-1}
            className="font-editorial text-3xl"
          >
            RSVP
          </h2>
          <p className="text-sm text-muted-foreground">
            Your response applies to all events on this invitation.
          </p>
          {notice && (
            <p
              role="status"
              className="rounded-md bg-primary-tint p-3 text-primary"
            >
              {notice}
            </p>
          )}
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
            <div className="space-y-3">
              <p className="font-semibold">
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
                  onClick={() => setEditing(true)}
                >
                  Edit RSVP
                </button>
              )}
            </div>
          )}
          {!invitation.canRespond ? (
            <p className="rounded-md border p-3">
              The RSVP deadline has passed. Contact your organizer if your plans
              change.
            </p>
          ) : (
            (editing || invitation.rsvp.status === "PENDING") && (
              <form onSubmit={send} className="space-y-4">
                <fieldset className="space-y-2">
                  <legend className="font-semibold">Response</legend>
                  <div className="flex flex-wrap gap-3">
                    {(["ACCEPTED", "DECLINED"] as const).map((value) => (
                      <label
                        key={value}
                        className="flex min-h-11 items-center gap-2 rounded-md border px-3"
                      >
                        <input
                          type="radio"
                          name="response"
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
                      onChange={(event) => setCount(Number(event.target.value))}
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
                  <button className={primary} disabled={pending}>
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
      </main>
      {invitation.livestreams.length > 0 && (
        <section
          aria-label="Livestream and recordings"
          className="mx-auto max-w-5xl space-y-4 px-4 pb-8 sm:px-8"
        >
          <h2 className="font-editorial text-3xl">
            Livestream &amp; recordings
          </h2>
          <div className="grid gap-4 md:grid-cols-2">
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
