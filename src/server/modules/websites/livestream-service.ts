import "server-only";
import { Types, type ClientSession } from "mongoose";
import type { SessionIdentity } from "@/server/auth/auth-tokens";
import { organizerMutation } from "@/server/modules/organizers/organizer-members";
import { requireWeddingAccess } from "@/server/modules/weddings/wedding-access";
import {
  invalidPlanning,
  planningConflict,
  planningDto,
} from "@/server/modules/planning/planning-read";
import {
  planningId,
  planningRow,
  type PlanningRow,
} from "@/server/modules/planning/planning-store";
import {
  youtubeEmbed,
  youtubeId,
  youtubeWatch,
} from "@/shared/contracts/youtube";
import type {
  PublicEvent,
  PublicStream,
  StreamDto,
  StreamFilters,
  StreamInput,
  StreamPatch,
} from "@/shared/contracts/websites";
import {
  checkWebsiteRevision,
  streamMissing,
  websiteStore,
  type StreamRow,
} from "./website-store";

function streamDto(row: StreamRow): StreamDto {
  return {
    id: String(row._id),
    eventId: String(row.eventId),
    revision: row.revision,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    title: row.title,
    description: row.description,
    youtubeVideoId: row.youtubeVideoId,
    mode: row.mode,
    scheduledAt: row.scheduledAt?.toISOString(),
    enabled: row.enabled,
    visibility: row.visibility,
  };
}
export function publicEvent(row: PlanningRow, timezone: string): PublicEvent {
  const {
    id,
    name,
    status,
    description,
    localStartDate,
    localEndDate,
    startsAt,
    endsAt,
    location,
    dressCode,
  } = planningDto("events", row, timezone);
  return {
    id,
    name,
    status,
    description,
    localStartDate,
    localEndDate,
    startsAt,
    endsAt,
    location,
    dressCode,
  };
}
export async function visibleStreams(
  weddingId: Types.ObjectId,
  events: PlanningRow[],
  publicOnly: boolean,
  session?: ClientSession,
  invitationEventIds?: ReadonlySet<string>,
): Promise<PublicStream[]> {
  if (!events.length) return [];
  const allowed = new Map(events.map((event) => [String(event._id), event]));
  const { streams } = await websiteStore();
  const rows = await streams
    .find(
      {
        weddingId,
        enabled: true,
        eventId: { $in: events.map((event) => event._id) },
        ...(publicOnly ? { visibility: "PUBLISHED_WEBSITE" as const } : {}),
      },
      { session },
    )
    .sort({ scheduledAt: 1, _id: 1 })
    .toArray();
  return rows
    .filter((row) =>
      row.visibility === "PUBLISHED_WEBSITE"
        ? allowed.get(String(row.eventId))?.visibility === "PUBLISHED_WEBSITE"
        : !invitationEventIds || invitationEventIds.has(String(row.eventId)),
    )
    .map((row) => ({
      eventId: String(row.eventId),
      title: row.title,
      description: row.description,
      mode: row.mode,
      scheduledAt: row.scheduledAt?.toISOString(),
      watchUrl: youtubeWatch(row.youtubeVideoId),
      embedUrl: youtubeEmbed(row.youtubeVideoId),
    }));
}
async function findStream(
  weddingId: Types.ObjectId,
  id: string,
  session?: ClientSession,
) {
  const { streams } = await websiteStore();
  const row = await streams.findOne(
    { _id: planningId(id), weddingId },
    { session },
  );
  if (!row) throw streamMissing();
  return row;
}
function verifiedVideo(url: string) {
  const id = youtubeId(url);
  if (!id)
    throw invalidPlanning(
      "Enter a supported HTTPS YouTube video or livestream URL.",
    );
  return id;
}
function validateVisibility(
  row: Pick<StreamRow, "visibility" | "enabled">,
  event: PlanningRow,
) {
  if (
    (row.visibility === "PUBLISHED_WEBSITE" &&
      event.visibility !== "PUBLISHED_WEBSITE") ||
    (row.enabled &&
      (event.visibility === "ORGANIZERS_ONLY" ||
        !["SCHEDULED", "COMPLETED"].includes(event.status ?? "")))
  )
    throw invalidPlanning(
      "The selected event must allow this livestream visibility before it can appear for guests.",
    );
}
export async function currentStream(userId: string, id: string) {
  const { wedding } = await requireWeddingAccess(userId);
  return streamDto(await findStream(wedding._id, id));
}
export async function listStreams(
  userId: string,
  { eventId, page, limit }: StreamFilters,
) {
  const { wedding } = await requireWeddingAccess(userId);
  const { streams } = await websiteStore();
  const scope = {
    weddingId: wedding._id,
    ...(eventId ? { eventId: planningId(eventId) } : {}),
  };
  const [rows, total] = await Promise.all([
    streams
      .find(scope)
      .sort({ scheduledAt: 1, _id: 1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .toArray(),
    streams.countDocuments(scope),
  ]);
  return {
    data: rows.map(streamDto),
    meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
  };
}
export function createStream(identity: SessionIdentity, input: StreamInput) {
  return organizerMutation(identity, false, async ({ wedding }, session) => {
    const { db, streams } = await websiteStore();
    const event = await planningRow(
      db,
      "events",
      wedding._id,
      input.eventId,
      session,
    );
    if (
      await streams.findOne(
        { weddingId: wedding._id, eventId: event._id },
        { session },
      )
    )
      throw planningConflict(
        "LIVESTREAM_EXISTS",
        "This event already has a livestream. Edit the existing record.",
      );
    const now = new Date();
    const row: StreamRow = {
      _id: new Types.ObjectId(),
      weddingId: wedding._id,
      eventId: event._id,
      createdByUserId: planningId(identity.userId),
      title: input.title,
      description: input.description,
      youtubeVideoId: verifiedVideo(input.youtubeUrl),
      mode: input.mode ?? "LIVE",
      visibility: input.visibility ?? "INVITED_GUESTS",
      enabled: input.enabled ?? false,
      scheduledAt: input.scheduledAt ? new Date(input.scheduledAt) : undefined,
      revision: 1,
      createdAt: now,
      updatedAt: now,
    };
    validateVisibility(row, event);
    await streams.insertOne(row, { session });
    return streamDto(row);
  });
}
export function updateStream(
  identity: SessionIdentity,
  id: string,
  input: StreamPatch,
) {
  return organizerMutation(identity, false, async ({ wedding }, session) => {
    const { db, streams } = await websiteStore();
    const row = await findStream(wedding._id, id, session);
    checkWebsiteRevision(row, input.expectedRevision);
    const event = await planningRow(
      db,
      "events",
      wedding._id,
      String(row.eventId),
      session,
    );
    const next = {
      ...row,
      title: input.title ?? row.title,
      description:
        input.description === undefined
          ? row.description
          : (input.description ?? undefined),
      youtubeVideoId:
        input.youtubeUrl === undefined
          ? row.youtubeVideoId
          : verifiedVideo(input.youtubeUrl),
      mode: input.mode ?? row.mode,
      scheduledAt:
        input.scheduledAt === undefined
          ? row.scheduledAt
          : input.scheduledAt
            ? new Date(input.scheduledAt)
            : undefined,
      enabled: input.enabled ?? row.enabled,
      visibility: input.visibility ?? row.visibility,
      revision: row.revision + 1,
      updatedAt: new Date(),
    };
    validateVisibility(next, event);
    if (!next.description) delete next.description;
    if (!next.scheduledAt) delete next.scheduledAt;
    await streams.replaceOne({ _id: row._id, weddingId: wedding._id }, next, {
      session,
    });
    return streamDto(next);
  });
}
export function removeStream(
  identity: SessionIdentity,
  id: string,
  expectedRevision: number,
) {
  return organizerMutation(identity, false, async ({ wedding }, session) => {
    const row = await findStream(wedding._id, id, session);
    checkWebsiteRevision(row, expectedRevision);
    await (
      await websiteStore()
    ).streams.deleteOne({ _id: row._id, weddingId: wedding._id }, { session });
  });
}
