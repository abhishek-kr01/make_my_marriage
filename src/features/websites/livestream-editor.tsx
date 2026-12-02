"use client";

import { notify } from "@/components/notifications";

import { WorkspacePageHeader } from "@/features/weddings/workspace-page-header";

import { useState, type FormEvent } from "react";
import { Plus, Radio } from "lucide-react";
import { accountInputClass } from "@/features/auth/auth-fields";
import { GuestDialog } from "@/features/guests/guest-dialog";
import {
  OrganizerRequestError,
  organizerRequest,
  primary,
  secondary,
} from "@/features/organizers/organizer-client";
import { localInstant } from "@/features/planning/planning-display";
import type { EventDTO } from "@/shared/contracts/planning";
import type { StreamDto } from "@/shared/contracts/websites";
import {
  youtubeEmbed,
  youtubeId,
  youtubeWatch,
} from "@/shared/contracts/youtube";
import { StreamPlayer } from "./stream-player";

const base = "/api/v1/livestreams";
type StreamDraft = Pick<
  StreamDto,
  "eventId" | "title" | "description" | "mode" | "enabled" | "visibility"
> & { youtubeUrl: string; scheduledLocal: string };
const initialDraft: StreamDraft = {
  eventId: "",
  title: "",
  description: "",
  mode: "LIVE",
  enabled: false,
  visibility: "INVITED_GUESTS",
  youtubeUrl: "",
  scheduledLocal: "",
};

function localDateTime(instant: string | undefined, timezone: string) {
  return instant
    ? new Intl.DateTimeFormat("sv-SE", {
        timeZone: timezone,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23",
      })
        .format(new Date(instant))
        .replace(" ", "T")
    : "";
}

export function LivestreamEditor({
  initial,
  events,
  timezone,
}: {
  initial: StreamDto[];
  events: EventDTO[];
  timezone: string;
}) {
  const [rows, setRows] = useState(initial);
  const [draft, setDraft] = useState<StreamDraft>();
  const [current, setCurrent] = useState<StreamDto>();
  const [remove, setRemove] = useState(false);
  const [pending, setPending] = useState(false);
  const [feedback, setFeedback] = useState<{
    message: string;
    code?: string;
    review?: boolean;
  }>();
  const assigned = new Set(rows.map((row) => row.eventId));
  const event = events.find((option) => option.id === draft?.eventId);
  const candidate = draft ? youtubeId(draft.youtubeUrl) : undefined;
  const canEnable =
    event &&
    event.visibility !== "ORGANIZERS_ONLY" &&
    (event.status === "SCHEDULED" || event.status === "COMPLETED");
  const selectEvent = (eventId: string) => {
    if (!draft) return;
    const option = events.find((row) => row.id === eventId);
    setDraft({
      ...draft,
      eventId,
      title: draft.title || (option?.name ?? ""),
      visibility:
        option?.visibility === "PUBLISHED_WEBSITE"
          ? draft.visibility
          : "INVITED_GUESTS",
      enabled: option?.visibility === "ORGANIZERS_ONLY" ? false : draft.enabled,
    });
  };
  function edit(row?: StreamDto) {
    setRemove(false);
    setCurrent(row);
    setDraft(
      row
        ? {
            eventId: row.eventId,
            title: row.title,
            description: row.description,
            mode: row.mode,
            enabled: row.enabled,
            visibility: row.visibility,
            scheduledLocal: localDateTime(row.scheduledAt, timezone),
            youtubeUrl: youtubeWatch(row.youtubeVideoId),
          }
        : initialDraft,
    );
    setFeedback(undefined);
  }
  function close() {
    setDraft(undefined);
    setCurrent(undefined);
    setRemove(false);
    setFeedback(undefined);
  }
  async function act(run: () => Promise<void>) {
    setPending(true);
    setFeedback(undefined);
    try {
      await run();
    } catch (problem) {
      setFeedback({
        message:
          problem instanceof Error ? problem.message : "Please try again.",
        code:
          problem instanceof OrganizerRequestError ? problem.code : undefined,
      });
    } finally {
      setPending(false);
    }
  }
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!draft || !candidate) return;
    await act(async () => {
      const [date, time] = draft.scheduledLocal.split("T");
      const scheduledAt = draft.scheduledLocal
        ? localInstant(date, time, timezone)
        : undefined;
      const fields = {
        title: draft.title,
        youtubeUrl: draft.youtubeUrl,
        mode: draft.mode,
        enabled: draft.enabled,
        visibility: draft.visibility,
      };
      const { data } = current
        ? await organizerRequest<{ data: StreamDto }>(
            base + "/" + current.id,
            "PATCH",
            {
              ...fields,
              expectedRevision: current.revision,
              description: draft.description?.trim() || null,
              scheduledAt: scheduledAt ?? null,
            },
          )
        : await organizerRequest<{ data: StreamDto }>(base, "POST", {
            ...fields,
            eventId: draft.eventId,
            description: draft.description?.trim() || undefined,
            scheduledAt,
          });
      setRows((previous) =>
        [...previous.filter((row) => row.id !== data.id), data].sort((a, b) =>
          (a.scheduledAt ?? "").localeCompare(b.scheduledAt ?? ""),
        ),
      );
      notify(current ? "Livestream changes saved." : "Livestream added.");
      close();
    });
  }
  function deleteStream() {
    if (!current) return;
    void act(async () => {
      await organizerRequest(
        base + "/" + current.id + "?expectedRevision=" + current.revision,
        "DELETE",
      );
      setRows((previous) => previous.filter((row) => row.id !== current.id));
      notify("Livestream removed.");
      close();
    });
  }
  return (
    <div className="workspace-page workspace-focused">
      <WorkspacePageHeader
        title="Livestream"
        description="Connect YouTube livestreams or recordings to your wedding events."
        actions={
          <button
            type="button"
            className={primary}
            disabled={events.length === assigned.size}
            onClick={() => edit()}
          >
            <Plus size={17} aria-hidden="true" /> Add livestream
          </button>
        }
      />
      {!rows.length ? (
        <section className="workspace-card space-y-3">
          <Radio className="text-primary" aria-hidden="true" />
          <h2 className="card-title">No livestreams connected yet</h2>
          <p className="text-muted-foreground">
            {events.length
              ? "Add a YouTube link to an event to share it with eligible guests."
              : "Create a wedding event before adding a livestream."}
          </p>
        </section>
      ) : (
        <section className="space-y-4">
          <h2 className="section-title">Configured event streams</h2>
          <div className="record-grid">
            {rows.map((row) => (
              <article
                key={row.id}
                className="min-w-0 space-y-3 rounded-xl border bg-card p-5"
              >
                <div className="flex flex-wrap gap-2 text-xs font-semibold">
                  <span className="rounded-full bg-primary-tint px-2 py-1 text-primary">
                    {row.mode === "LIVE" ? "Livestream" : "Recording"}
                  </span>
                  <span className="rounded-full bg-secondary px-2 py-1">
                    {row.enabled ? "Enabled" : "Disabled"}
                  </span>
                </div>
                <h3 className="card-title font-editorial">{row.title}</h3>
                <p className="text-sm">
                  {events.find((item) => item.id === row.eventId)?.name} ·{" "}
                  {row.visibility === "INVITED_GUESTS"
                    ? "Invited guests"
                    : "Published website"}
                </p>
                {row.scheduledAt && (
                  <p className="text-sm text-muted-foreground">
                    {localDateTime(row.scheduledAt, timezone).replace("T", " ")}{" "}
                    · {timezone}
                  </p>
                )}
                {row.description && (
                  <p className="whitespace-pre-wrap break-words">
                    {row.description}
                  </p>
                )}
                <button className={secondary} onClick={() => edit(row)}>
                  View and edit
                </button>
              </article>
            ))}
          </div>
        </section>
      )}
      {draft && (
        <GuestDialog
          title={
            remove
              ? "Remove livestream?"
              : current
                ? "Edit livestream"
                : "Add livestream"
          }
          pending={pending}
          close={close}
        >
          {remove ? (
            <div className="space-y-4">
              <p>
                This removes the livestream from the wedding. The video remains
                available on YouTube according to its sharing settings.
              </p>
              <div className="flex flex-wrap gap-2">
                <button className={secondary} onClick={() => setRemove(false)}>
                  Cancel
                </button>
                <button
                  className={primary}
                  disabled={pending}
                  onClick={deleteStream}
                >
                  Remove livestream
                </button>
              </div>
            </div>
          ) : (
            <form className="space-y-4" onSubmit={(event) => void save(event)}>
              <fieldset disabled={pending} className="space-y-3">
                <label className="block text-sm font-semibold">
                  Event
                  <select
                    className={accountInputClass}
                    value={draft.eventId}
                    disabled={Boolean(current)}
                    required
                    onChange={(e) => selectEvent(e.target.value)}
                  >
                    <option value="">Choose an event</option>
                    {events
                      .filter(
                        (row) =>
                          !assigned.has(row.id) || row.id === current?.eventId,
                      )
                      .map((row) => (
                        <option key={row.id} value={row.id}>
                          {row.name}
                        </option>
                      ))}
                  </select>
                </label>
                <label className="block text-sm font-semibold">
                  Title
                  <input
                    className={accountInputClass}
                    required
                    maxLength={120}
                    value={draft.title}
                    onChange={(e) =>
                      setDraft({ ...draft, title: e.target.value })
                    }
                  />
                </label>
                <label className="block text-sm font-semibold">
                  YouTube URL
                  <input
                    className={accountInputClass}
                    required
                    type="url"
                    maxLength={2048}
                    value={draft.youtubeUrl}
                    onChange={(e) =>
                      setDraft({ ...draft, youtubeUrl: e.target.value })
                    }
                  />
                </label>
                {draft.youtubeUrl && !candidate && (
                  <p className="text-sm text-destructive">
                    Enter a supported HTTPS YouTube video or livestream URL.
                  </p>
                )}
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="block text-sm font-semibold">
                    Playback type
                    <select
                      className={accountInputClass}
                      value={draft.mode}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          mode: e.target.value as StreamDto["mode"],
                        })
                      }
                    >
                      <option value="LIVE">Live</option>
                      <option value="RECORDING">Recording</option>
                    </select>
                  </label>
                  <label className="block text-sm font-semibold">
                    Visibility
                    <select
                      className={accountInputClass}
                      value={draft.visibility}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          visibility: e.target.value as StreamDto["visibility"],
                        })
                      }
                    >
                      <option value="INVITED_GUESTS">Invited guests</option>
                      <option
                        value="PUBLISHED_WEBSITE"
                        disabled={event?.visibility !== "PUBLISHED_WEBSITE"}
                      >
                        Published website
                      </option>
                    </select>
                  </label>
                </div>
                <label className="block text-sm font-semibold">
                  Scheduled start ({timezone})
                  <input
                    className={accountInputClass}
                    type="datetime-local"
                    value={draft.scheduledLocal}
                    onChange={(e) =>
                      setDraft({ ...draft, scheduledLocal: e.target.value })
                    }
                  />
                </label>
                <label className="block text-sm font-semibold">
                  Description
                  <textarea
                    className={accountInputClass}
                    rows={3}
                    maxLength={2000}
                    value={draft.description ?? ""}
                    onChange={(e) =>
                      setDraft({ ...draft, description: e.target.value })
                    }
                  />
                </label>
                <label className="flex min-h-11 items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={draft.enabled}
                    disabled={!canEnable && !draft.enabled}
                    onChange={(e) =>
                      setDraft({ ...draft, enabled: e.target.checked })
                    }
                  />{" "}
                  Enable guest playback
                </label>
                {event && !canEnable && (
                  <p className="text-sm text-muted-foreground">
                    Enable playback after scheduling a guest-visible event.
                  </p>
                )}
              </fieldset>
              {candidate && (
                <StreamPlayer
                  key={candidate}
                  stream={{
                    eventId: draft.eventId,
                    title: "YouTube preview",
                    mode: draft.mode,
                    watchUrl: youtubeWatch(candidate),
                    embedUrl: youtubeEmbed(candidate),
                  }}
                  timezone={timezone}
                />
              )}
              {current?.mode === "LIVE" && draft.mode === "LIVE" && (
                <button
                  className={secondary}
                  type="button"
                  onClick={() =>
                    setDraft({ ...draft, mode: "RECORDING", youtubeUrl: "" })
                  }
                >
                  Replace with recording
                </button>
              )}
              <div className="flex flex-wrap gap-2">
                <button
                  className={primary}
                  type="submit"
                  disabled={pending || !candidate}
                >
                  {pending
                    ? "Saving…"
                    : current
                      ? "Save changes"
                      : "Add livestream"}
                </button>
                {current && (
                  <button
                    type="button"
                    className={secondary}
                    disabled={pending}
                    onClick={() => setRemove(true)}
                  >
                    Remove
                  </button>
                )}
              </div>
            </form>
          )}
          {feedback && (
            <div className="mt-3 space-y-2">
              <p
                role={feedback.review ? "status" : "alert"}
                className={
                  feedback.review
                    ? "text-sm text-muted-foreground"
                    : "text-sm text-destructive"
                }
              >
                {feedback.message}
              </p>
              {feedback.code === "REVISION_CONFLICT" && current && (
                <button
                  type="button"
                  className={secondary}
                  disabled={pending}
                  onClick={() =>
                    void act(async () => {
                      const { data } = await organizerRequest<{
                        data: StreamDto;
                      }>(base + "/" + current.id);
                      setCurrent(data);
                      setFeedback({
                        review: true,
                        message:
                          "Latest revision loaded. Review your edits before saving again.",
                      });
                    })
                  }
                >
                  Load latest revision and keep edits
                </button>
              )}
            </div>
          )}
        </GuestDialog>
      )}
    </div>
  );
}
