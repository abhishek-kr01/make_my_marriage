"use client";

import { useState } from "react";
import { ExternalLink, Play } from "lucide-react";
import { secondary } from "@/features/organizers/organizer-client";
import type { PublicStream } from "@/shared/contracts/websites";

export function StreamPlayer({
  stream,
  timezone,
}: {
  stream: PublicStream;
  timezone: string;
}) {
  const [loaded, setLoaded] = useState(false);
  return (
    <article className="min-w-0 rounded-xl border bg-card p-4 text-foreground sm:p-5">
      <p className="mb-1 text-xs font-semibold uppercase tracking-widest text-primary">
        {stream.mode === "LIVE" ? "Livestream" : "Recording"}
      </p>
      <h3 className="font-editorial text-2xl break-words">{stream.title}</h3>
      {stream.scheduledAt && (
        <p className="mt-1 text-sm text-muted-foreground">
          {new Intl.DateTimeFormat("en-IN", {
            dateStyle: "medium",
            timeStyle: "short",
            timeZone: timezone,
          }).format(new Date(stream.scheduledAt))}
        </p>
      )}
      {stream.description && (
        <p className="mt-2 text-sm whitespace-pre-wrap break-words">
          {stream.description}
        </p>
      )}
      <div className="mt-4 aspect-video overflow-hidden rounded-lg border bg-secondary">
        {loaded ? (
          <iframe
            className="size-full"
            src={stream.embedUrl}
            title={stream.title}
            referrerPolicy="origin"
            allow="encrypted-media; picture-in-picture; fullscreen"
            allowFullScreen
          />
        ) : (
          <button
            type="button"
            onClick={() => setLoaded(true)}
            className="flex size-full flex-col items-center justify-center gap-2 p-4 text-sm font-semibold text-primary"
          >
            <Play aria-hidden="true" size={26} /> Load YouTube player
          </button>
        )}
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <a
          className={secondary}
          href={stream.watchUrl}
          target="_blank"
          rel="noreferrer"
        >
          Watch on YouTube <ExternalLink aria-hidden="true" size={15} />
        </a>
        {loaded && (
          <p className="text-sm text-muted-foreground">
            If the player is unavailable, open the video on YouTube.
          </p>
        )}
      </div>
    </article>
  );
}
