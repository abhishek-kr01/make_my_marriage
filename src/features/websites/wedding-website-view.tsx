import type { CSSProperties, ReactNode } from "react";
import { CalendarDays, MapPin } from "lucide-react";
import {
  displayWeddingDate,
  localCalendarDate,
} from "@/shared/contracts/wedding-date";
import { zonedTime } from "@/features/planning/planning-display";
import { websiteThemes, type PublicWebsite } from "@/shared/contracts/websites";
import { StreamPlayer } from "./stream-player";

const themeStyles = {
  ROYAL_TRADITIONAL: {
    background: "#faf4e8",
    border: "#c5a775",
    surface: "#fffdf7",
    accent: "#722f43",
    hero: "border-4 border-double rounded-t-[5rem] @sm:rounded-t-[9rem]",
    title: "font-editorial",
    align: "text-center",
  },
  FLORAL_ROMANCE: {
    background: "#fff3f3",
    border: "#e2c3cb",
    surface: "#fffafb",
    accent: "#803f56",
    hero: "border rounded-[2.5rem] @sm:rounded-[4rem]",
    title: "font-editorial italic",
    align: "text-center",
  },
  MODERN_MINIMAL: {
    background: "#f7f6f2",
    border: "#d4d2c8",
    surface: "#ffffff",
    accent: "#37413c",
    hero: "border-y",
    title: "font-sans font-semibold tracking-tight",
    align: "text-left",
  },
};
const fonts = {
  EDITORIAL: "font-editorial",
  CLASSIC: "font-serif",
  MODERN: "font-sans font-semibold tracking-tight",
};
export function ThemeThumbnail({ theme }: { theme: PublicWebsite["theme"] }) {
  const style = themeStyles[theme];
  return (
    <div
      aria-hidden="true"
      className={`flex min-h-36 items-center justify-center rounded-t-xl border-b px-5 py-4 ${style.align}`}
      style={{
        background: style.background,
        borderColor: style.border,
        color: style.accent,
      }}
    >
      <div
        className={`w-full px-3 py-4 ${style.hero}`}
        style={{ borderColor: style.border }}
      >
        <div className={`text-2xl ${style.title}`}>Aarav &amp; Meera</div>
        <div className="mt-2 text-[0.7rem] tracking-wider">14 January 2027</div>
      </div>
    </div>
  );
}
function daysUntil(date: string, zone: string) {
  const today = localCalendarDate(new Date(), zone);
  return Math.ceil((Date.parse(date) - Date.parse(today)) / 86_400_000);
}
export function WeddingWebsiteView({
  site,
  rsvpAction,
  children,
  sampleCover,
  today,
}: {
  site: PublicWebsite;
  rsvpAction?: ReactNode;
  children?: ReactNode;
  sampleCover?: ReactNode;
  today?: string;
}) {
  const style = themeStyles[site.theme];
  const centered = style.align === "text-center" ? " mx-auto" : "";
  const accent = site.primaryColor ?? style.accent;
  const titleFont = site.fontKey ? fonts[site.fontKey] : style.title;
  const scheme = {
    "--site-border": style.border,
    "--site-surface": style.surface,
    "--site-accent": accent,
  } as CSSProperties;
  const title = site.couple.partnerOneName + " & " + site.couple.partnerTwoName;
  const days =
    site.weddingDate &&
    (today
      ? Math.ceil(
          (Date.parse(site.weddingDate) - Date.parse(today)) / 86_400_000,
        )
      : daysUntil(site.weddingDate, site.timezone));
  return (
    <div
      data-theme={site.theme}
      className="@container min-w-0 text-[#252323]"
      style={{ ...scheme, backgroundColor: style.background }}
    >
      <div className="public-container [--public-content:75rem] [--public-gutter:clamp(16px,3.125cqi,40px)] space-y-8 py-4 @sm:space-y-10 @sm:py-7 @lg:py-9">
        {children}
        <header
          className={`relative isolate overflow-hidden border-[var(--site-border)] bg-[var(--site-surface)] px-5 py-10 @sm:px-8 @sm:py-13 ${style.hero} ${style.align}`}
        >
          <span
            aria-hidden="true"
            className="mb-4 inline-block h-1 w-12 rounded-full bg-[var(--site-accent)]"
          />
          {site.weddingTitle !== title && (
            <p className="mb-2 text-xs font-semibold tracking-[0.14em] uppercase break-words">
              {site.weddingTitle}
            </p>
          )}
          <h1
            className={`text-[clamp(2rem,1.4rem+3cqi,3.5rem)] leading-[1.1] break-words ${titleFont}`}
          >
            {title}
          </h1>
          {site.weddingDate && (
            <p className="mt-3 text-base">
              {displayWeddingDate(site.weddingDate)}
            </p>
          )}
          {sampleCover ??
            (site.heroUrl && (
              <div
                role="img"
                aria-label="Wedding cover"
                className={
                  "mt-6 aspect-video max-w-2xl rounded-lg bg-cover bg-center" +
                  centered
                }
                style={{ backgroundImage: `url("${site.heroUrl}")` }}
              />
            ))}
          {site.welcomeMessage && (
            <p
              className={
                "public-lead mt-5 whitespace-pre-wrap break-words" + centered
              }
            >
              {site.welcomeMessage}
            </p>
          )}
          {site.sections.countdown && typeof days === "number" && days >= 0 && (
            <p className="mt-5 text-sm font-semibold">
              {days === 0
                ? "Today is the wedding day"
                : `${days} ${days === 1 ? "day" : "days"} until the wedding`}
            </p>
          )}
        </header>
        {site.sections.introduction && site.coupleIntroduction && (
          <section className={"reading-measure " + style.align + centered}>
            <h2 className={`text-3xl ${titleFont}`}>Our story</h2>
            <p className="reading-measure mt-3 whitespace-pre-wrap break-words">
              {site.coupleIntroduction}
            </p>
          </section>
        )}
        {site.sections.events && site.events.length > 0 && (
          <section className="space-y-4" aria-label="Wedding events">
            <h2 className={`text-3xl ${titleFont}`}>Wedding events</h2>
            <div className="grid gap-4 @md:grid-cols-2 @5xl:grid-cols-3">
              {site.events.map((event) => (
                <article
                  key={event.id}
                  className="min-w-0 rounded-xl border border-[var(--site-border)] bg-[var(--site-surface)] p-4 @sm:p-5"
                >
                  <span
                    aria-hidden="true"
                    className="mb-2 block h-px w-7 bg-[var(--site-accent)]"
                  />
                  <h3 className={`card-title ${titleFont}`}>{event.name}</h3>
                  {event.localStartDate && (
                    <p className="mt-3 flex items-start gap-2 text-sm">
                      <CalendarDays
                        size={17}
                        className="shrink-0"
                        aria-hidden="true"
                      />
                      {displayWeddingDate(event.localStartDate)}
                      {event.startsAt
                        ? " · " + zonedTime(event.startsAt, site.timezone)
                        : ""}
                    </p>
                  )}
                  {event.localEndDate &&
                    event.localEndDate !== event.localStartDate && (
                      <p className="mt-1 text-sm">
                        Until {displayWeddingDate(event.localEndDate)}
                        {event.endsAt
                          ? " · " + zonedTime(event.endsAt, site.timezone)
                          : ""}
                      </p>
                    )}
                  {event.location && (
                    <div className="mt-2 flex items-start gap-2 text-sm">
                      <MapPin
                        size={17}
                        className="shrink-0"
                        aria-hidden="true"
                      />
                      <div className="min-w-0 break-words">
                        {[
                          event.location.venueName,
                          event.location.addressLine1,
                          event.location.addressLine2,
                          event.location.city,
                          event.location.postalCode,
                        ]
                          .filter(Boolean)
                          .join(", ")}
                        {event.location.mapsUrl && (
                          <a
                            className="ml-2 inline-flex min-h-11 items-center font-semibold underline"
                            href={event.location.mapsUrl}
                            target="_blank"
                            rel="noreferrer"
                          >
                            Directions
                          </a>
                        )}
                      </div>
                    </div>
                  )}
                  {event.description && (
                    <p className="reading-measure mt-3 whitespace-pre-wrap break-words">
                      {event.description}
                    </p>
                  )}
                  {event.dressCode && (
                    <p className="mt-2 text-sm break-words">
                      Dress code · {event.dressCode}
                    </p>
                  )}
                </article>
              ))}
            </div>
          </section>
        )}
        {site.sections.livestream && site.livestreams.length > 0 && (
          <section className="space-y-4">
            <h2 className={`text-3xl ${titleFont}`}>
              Livestream &amp; recordings
            </h2>
            <div className="grid gap-4 @md:grid-cols-2">
              {site.livestreams.map((stream) => (
                <StreamPlayer
                  key={stream.eventId}
                  stream={stream}
                  timezone={site.timezone}
                />
              ))}
            </div>
          </section>
        )}
        {(site.sections.rsvp || site.galleryAvailable || site.contact) && (
          <div className="grid gap-3 @sm:grid-cols-2">
            {site.sections.rsvp && (
              <section className="space-y-2 rounded-xl border border-[var(--site-border)] bg-[var(--site-surface)] p-5">
                <h2 className={`text-2xl ${titleFont}`}>RSVP</h2>
                {site.rsvpAvailable && rsvpAction ? (
                  rsvpAction
                ) : (
                  <p>Use the personal invitation sent to your guest group.</p>
                )}
              </section>
            )}
            {site.galleryAvailable && (
              <section className="space-y-2 rounded-xl border border-[var(--site-border)] bg-[var(--site-surface)] p-5">
                <h2 className={`text-2xl ${titleFont}`}>Photo gallery</h2>
                <p>Use the gallery link shared by the organizers.</p>
              </section>
            )}
            {site.contact && (
              <section className="space-y-2 rounded-xl border border-[var(--site-border)] bg-[var(--site-surface)] p-5">
                <h2 className={`text-2xl ${titleFont}`}>Contact</h2>
                {site.contact.name && (
                  <p className="break-words">{site.contact.name}</p>
                )}
                {site.contact.email && (
                  <a
                    className="block break-all underline"
                    href={"mailto:" + site.contact.email}
                  >
                    {site.contact.email}
                  </a>
                )}
                {site.contact.phone && (
                  <a
                    className="block underline"
                    href={"tel:" + site.contact.phone.replace(/[^+\d]/g, "")}
                  >
                    {site.contact.phone}
                  </a>
                )}
              </section>
            )}
          </div>
        )}
        <footer className="border-t border-[var(--site-border)] pt-4 text-sm">
          {title} ·{" "}
          {websiteThemes.find((theme) => theme.key === site.theme)?.name}
        </footer>
      </div>
    </div>
  );
}
