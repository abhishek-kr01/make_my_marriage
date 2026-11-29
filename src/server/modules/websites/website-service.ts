import "server-only";
import { Types, type ClientSession } from "mongoose";
import type { SessionIdentity } from "@/server/auth/auth-tokens";
import { isDuplicateKey } from "@/server/database/connection";
import { organizerMutation } from "@/server/modules/organizers/organizer-members";
import {
  invalidPlanning,
  planningConflict,
} from "@/server/modules/planning/planning-read";
import { type PlanningRow } from "@/server/modules/planning/planning-store";
import { requireWeddingAccess } from "@/server/modules/weddings/wedding-access";
import {
  weddingStore,
  withinWeddingRetention,
  type WeddingRecord,
} from "@/server/modules/weddings/wedding-store";
import {
  defaultSections,
  websiteSlug,
  type PublicWebsite,
  type WebsiteCustomization,
  type WebsiteDto,
  type WebsiteInput,
  type WebsitePatch,
} from "@/shared/contracts/websites";
import { publicEvent, visibleStreams } from "./livestream-service";
import {
  coverUploadAvailable,
  findCover,
  retireWebsiteCover,
  websiteCover,
} from "./website-cover";
import {
  checkWebsiteRevision,
  websiteMissing,
  websiteStore,
  type WebsiteRow,
} from "./website-store";

function websiteDto(row: WebsiteRow): WebsiteDto {
  return {
    id: String(row._id),
    slug: row.slug,
    status: row.status,
    visibility: row.visibility,
    theme: row.theme,
    revision: row.revision,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    customization: row.customization,
    publishedAt: row.publishedAt?.toISOString(),
  };
}
function generatedSlug(wedding: WeddingRecord) {
  const candidate = [
    wedding.couple?.partnerOneName,
    wedding.couple?.partnerTwoName,
    wedding.weddingDate,
  ]
    .filter(Boolean)
    .join("-")
    .normalize("NFKD")
    .replace(/\p{Mark}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .slice(0, 94)
    .replace(/^-|-$/g, "");
  return websiteSlug.safeParse(candidate).success ? candidate : "wedding";
}
const slugConflict = () =>
  planningConflict(
    "SLUG_IN_USE",
    "This website address is already in use. Choose another address.",
  );
async function assetAvailable(
  weddingId: Types.ObjectId,
  id: string,
  session: ClientSession,
) {
  if (!(await findCover(weddingId, id, session))) {
    throw invalidPlanning("Choose an available cover image from this wedding.");
  }
}
function mergeCustomization(
  current: WebsiteCustomization,
  patch?: WebsitePatch["customization"],
): WebsiteCustomization {
  if (!patch) return current;
  const { sections, ...fields } = patch;
  const optional = Object.fromEntries(
    Object.entries({ ...current, ...fields }).filter(
      ([key, value]) => key !== "sections" && value != null,
    ),
  );
  return { ...optional, sections: { ...current.sections, ...sections } };
}
async function siteForWedding(
  weddingId: Types.ObjectId,
  session?: ClientSession,
) {
  return (await websiteStore()).sites.findOne({ weddingId }, { session });
}
export async function currentWebsite(userId: string) {
  const { wedding } = await requireWeddingAccess(userId);
  const row = await siteForWedding(wedding._id);
  return row ? websiteDto(row) : null;
}
export async function createWebsite(
  identity: SessionIdentity,
  value: WebsiteInput,
) {
  for (let suffix = 1; suffix <= 12; suffix++) {
    try {
      return await organizerMutation(
        identity,
        false,
        async ({ wedding }, session) => {
          if (await siteForWedding(wedding._id, session))
            throw planningConflict(
              "WEBSITE_EXISTS",
              "This wedding already has a website.",
            );
          const base = generatedSlug(wedding);
          const slug =
            value.slug ?? (suffix === 1 ? base : base + "-" + suffix);
          const { sites } = await websiteStore();
          const customization = mergeCustomization(
            { sections: defaultSections },
            value.customization,
          );
          if (customization.heroAssetId)
            await assetAvailable(
              wedding._id,
              customization.heroAssetId,
              session,
            );
          const now = new Date();
          const row: WebsiteRow = {
            _id: new Types.ObjectId(),
            weddingId: wedding._id,
            slug,
            theme: value.theme ?? "ROYAL_TRADITIONAL",
            visibility: value.visibility ?? "INVITATION_ONLY",
            status: "DRAFT",
            customization,
            revision: 1,
            createdAt: now,
            updatedAt: now,
          };
          await sites.insertOne(row, { session });
          return websiteDto(row);
        },
      );
    } catch (error) {
      if (!isDuplicateKey(error)) throw error;
      if (value.slug) throw slugConflict();
    }
  }
  throw slugConflict();
}
export async function updateWebsite(
  identity: SessionIdentity,
  input: WebsitePatch,
) {
  try {
    return await organizerMutation(
      identity,
      false,
      async ({ wedding }, session) => {
        const row = await siteForWedding(wedding._id, session);
        if (!row) throw websiteMissing();
        checkWebsiteRevision(row, input.expectedRevision);
        if (
          row.publishedAt &&
          input.slug !== undefined &&
          row.slug !== input.slug
        )
          throw planningConflict(
            "SLUG_LOCKED",
            "The website address is permanent after first publication.",
          );
        const customization = mergeCustomization(
          row.customization,
          input.customization,
        );
        if (
          customization.heroAssetId &&
          (input.customization?.heroAssetId !== undefined ||
            row.status === "PUBLISHED")
        )
          await assetAvailable(wedding._id, customization.heroAssetId, session);
        const next: WebsiteRow = {
          ...row,
          slug: input.slug ?? row.slug,
          theme: input.theme ?? row.theme,
          visibility: input.visibility ?? row.visibility,
          customization,
          revision: row.revision + 1,
          updatedAt: new Date(),
        };
        await (
          await websiteStore()
        ).sites.replaceOne({ _id: row._id, weddingId: wedding._id }, next, {
          session,
        });
        if (row.customization.heroAssetId !== customization.heroAssetId)
          await retireWebsiteCover(
            wedding._id,
            row.customization.heroAssetId,
            session,
          );
        return websiteDto(next);
      },
    );
  } catch (error) {
    if (isDuplicateKey(error)) throw slugConflict();
    throw error;
  }
}
export function changePublication(
  identity: SessionIdentity,
  revision: number,
  publish: boolean,
) {
  return organizerMutation(identity, false, async ({ wedding }, session) => {
    const row = await siteForWedding(wedding._id, session);
    if (!row) throw websiteMissing();
    checkWebsiteRevision(row, revision);
    const status = publish ? "PUBLISHED" : "UNPUBLISHED";
    if (row.status === status) return websiteDto(row);
    if (!publish && row.status === "DRAFT")
      throw invalidPlanning("Publish the website before unpublishing it.");
    if (publish && row.customization.heroAssetId)
      await assetAvailable(wedding._id, row.customization.heroAssetId, session);
    const update = {
      status,
      updatedAt: new Date(),
      ...(publish && !row.publishedAt ? { publishedAt: new Date() } : {}),
    } as const;
    await (
      await websiteStore()
    ).sites.updateOne(
      { _id: row._id, weddingId: wedding._id },
      { $set: update, $inc: { revision: 1 } },
      { session },
    );
    return websiteDto({ ...row, ...update, revision: row.revision + 1 });
  });
}
async function selectableEvents(
  weddingId: Types.ObjectId,
  invitationEvents: PlanningRow[] = [],
  organizerInvitePreview = false,
) {
  const { db } = await websiteStore();
  return db
    .collection<PlanningRow>("events")
    .find({
      weddingId,
      status: { $in: ["SCHEDULED", "COMPLETED"] },
      localStartDate: { $type: "string" },
      $or: [
        { visibility: "PUBLISHED_WEBSITE" },
        {
          visibility: "INVITED_GUESTS",
          ...(organizerInvitePreview
            ? {}
            : { _id: { $in: invitationEvents.map((event) => event._id) } }),
        },
      ],
    })
    .sort({ localStartDate: 1, startsAt: 1, _id: 1 })
    .toArray();
}
async function projection(
  row: WebsiteRow,
  wedding: WeddingRecord,
  events: PlanningRow[],
  coverEndpoint: string,
  invitationEventIds?: ReadonlySet<string>,
  organizerPreview = false,
): Promise<PublicWebsite> {
  if (!wedding.couple) throw websiteMissing();
  const {
    primaryColor,
    fontKey,
    welcomeMessage,
    coupleIntroduction,
    sections,
    publicContact,
  } = row.customization;
  return {
    slug: row.slug,
    theme: row.theme,
    weddingTitle: wedding.title,
    couple: {
      partnerOneName: wedding.couple.partnerOneName,
      partnerTwoName: wedding.couple.partnerTwoName,
    },
    weddingDate: wedding.weddingDate ?? undefined,
    timezone: wedding.timezone,
    primaryColor,
    fontKey,
    heroUrl:
      row.customization.heroAssetId && coverUploadAvailable()
        ? coverEndpoint
        : undefined,
    welcomeMessage,
    coupleIntroduction: sections.introduction ? coupleIntroduction : undefined,
    sections,
    events:
      sections.events || organizerPreview
        ? events.map((event) => publicEvent(event, wedding.timezone))
        : [],
    livestreams:
      sections.livestream || organizerPreview
        ? await visibleStreams(
            wedding._id,
            events,
            !invitationEventIds,
            undefined,
            invitationEventIds,
          )
        : [],
    contact: sections.contact ? publicContact : undefined,
    rsvpAvailable:
      !organizerPreview && Boolean(invitationEventIds) && sections.rsvp,
    galleryAvailable:
      sections.gallery && Boolean(wedding.settings?.galleryEnabled),
  };
}
async function organizerSite(userId: string) {
  const { wedding } = await requireWeddingAccess(userId);
  const row = await siteForWedding(wedding._id);
  if (!row) throw websiteMissing();
  return { row, wedding };
}
async function publicSite(slug: string) {
  if (!websiteSlug.safeParse(slug).success) throw websiteMissing();
  const { sites } = await websiteStore();
  const site = await sites.findOne({
    slug,
    status: "PUBLISHED",
    visibility: "PUBLIC",
  });
  if (!site) throw websiteMissing();
  const { weddings } = await weddingStore();
  const wedding = await weddings
    .findOne({ _id: site.weddingId, lifecycle: "ACTIVE" })
    .lean();
  if (!wedding || !withinWeddingRetention(wedding)) throw websiteMissing();
  return { site, wedding };
}
export async function previewWebsite(userId: string) {
  const { row, wedding } = await organizerSite(userId);
  const includeInvited = row.visibility === "INVITATION_ONLY";
  const events = await selectableEvents(wedding._id, [], includeInvited);
  return projection(
    row,
    wedding,
    events,
    "/api/v1/websites/current/cover?v=" + row.revision,
    includeInvited
      ? new Set(events.map((event) => String(event._id)))
      : undefined,
    true,
  );
}
export async function publicWebsite(slug: string) {
  const { site, wedding } = await publicSite(slug);
  return projection(
    site,
    wedding,
    await selectableEvents(wedding._id),
    "/api/v1/public/websites/" + slug + "/cover",
  );
}
export async function organizerCover(userId: string) {
  return websiteCover((await organizerSite(userId)).row);
}
export async function publicCover(slug: string) {
  return websiteCover((await publicSite(slug)).site);
}
export async function invitationWebsiteLink(
  wedding: WeddingRecord,
  session?: ClientSession,
) {
  const { sites } = await websiteStore();
  const site = await sites.findOne(
    { weddingId: wedding._id, status: "PUBLISHED" },
    { session },
  );
  return site ? { slug: site.slug, url: "/invite?view=website" } : undefined;
}
async function invitedSite(wedding: WeddingRecord) {
  const site = await siteForWedding(wedding._id);
  if (!site || site.status !== "PUBLISHED") throw websiteMissing();
  return site;
}
export async function guestCover(wedding: WeddingRecord) {
  return websiteCover(await invitedSite(wedding));
}
export async function invitationWebsite(
  wedding: WeddingRecord,
  events: PlanningRow[],
) {
  const site = await invitedSite(wedding);
  const visible =
    site.visibility === "PUBLIC"
      ? await selectableEvents(wedding._id, events)
      : events;
  return projection(
    site,
    wedding,
    visible,
    "/api/v1/public/invitations/website/cover",
    new Set(events.map((event) => String(event._id))),
  );
}
