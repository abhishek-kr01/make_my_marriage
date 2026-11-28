import "server-only";
import { NextResponse, type NextRequest } from "next/server";
import { accessCookie } from "@/config/auth-config";
import { authenticatedAccount } from "@/server/modules/auth/auth-service";
import { invitationWebsiteContext } from "@/server/modules/guests/guest-invitations";
import { invalidPlanning } from "@/server/modules/planning/planning-read";
import {
  createStream,
  currentStream,
  listStreams,
  removeStream,
  updateStream,
} from "@/server/modules/websites/livestream-service";
import {
  changePublication,
  createWebsite,
  currentWebsite,
  guestCover,
  invitationWebsite,
  organizerCover,
  previewWebsite,
  publicCover,
  publicWebsite,
  updateWebsite,
} from "@/server/modules/websites/website-service";
import {
  coverLimitBytes,
  uploadWebsiteCover,
} from "@/server/modules/websites/website-cover";
import { guestTokenInput } from "@/shared/contracts/guests";
import {
  revisionInput,
  streamInput,
  streamPatch,
  streamQuery,
  websiteInput,
  websitePatch,
  websiteThemes,
} from "@/shared/contracts/websites";
import { endpoint, parseInput, readBytes } from "./auth-http";

const account = (req: NextRequest) =>
  authenticatedAccount(req.cookies.get(accessCookie)?.value);
const data = (value: unknown, status = 200) =>
  NextResponse.json({ data: value }, { status });
const read = { mutation: false };
function queryRevision(req: NextRequest) {
  const entries = [...req.nextUrl.searchParams];
  const value = req.nextUrl.searchParams.get("expectedRevision") ?? "";
  const expectedRevision = Number(value);
  if (
    entries.length !== 1 ||
    !/^\d+$/.test(value) ||
    !revisionInput.safeParse({ expectedRevision }).success
  )
    throw invalidPlanning("Provide the current revision.");
  return expectedRevision;
}
function coverResponse({
  bytes,
  contentType,
}: Awaited<ReturnType<typeof organizerCover>>) {
  return new NextResponse(Uint8Array.from(bytes), {
    headers: {
      "Content-Type": contentType,
      "X-Content-Type-Options": "nosniff",
    },
  });
}
function routeWith<K extends string>(
  key: K,
  run: (req: NextRequest, id: string) => Promise<NextResponse>,
  options?: typeof read,
) {
  return (req: NextRequest, ctx: { params: Promise<Record<K, string>> }) =>
    endpoint(
      async (request) => run(request, (await ctx.params)[key]),
      options,
    )(req);
}

export const themes = endpoint(
  async () =>
    data(
      websiteThemes.map(
        ({ key, name, description, previewUrl, allowedFontKeys }) => ({
          key,
          name,
          description,
          previewUrl,
          allowedFontKeys,
        }),
      ),
    ),
  read,
);
export const siteGet = endpoint(
  async (req) =>
    data(await currentWebsite((await account(req)).identity.userId)),
  read,
);
export const sitePost = endpoint(async (req) =>
  data(
    await createWebsite(
      (await account(req)).identity,
      await parseInput(req, websiteInput),
    ),
    201,
  ),
);
export const sitePatch = endpoint(async (req) =>
  data(
    await updateWebsite(
      (await account(req)).identity,
      await parseInput(req, websitePatch),
    ),
  ),
);
export const sitePreview = endpoint(
  async (req) =>
    data(await previewWebsite((await account(req)).identity.userId)),
  read,
);
export const sitePublish = endpoint(async (req) =>
  data(
    await changePublication(
      (await account(req)).identity,
      (await parseInput(req, revisionInput)).expectedRevision,
      true,
    ),
  ),
);
export const siteUnpublish = endpoint(async (req) =>
  data(
    await changePublication(
      (await account(req)).identity,
      (await parseInput(req, revisionInput)).expectedRevision,
      false,
    ),
  ),
);
export const sitePublic = routeWith(
  "slug",
  async (_req, slug) => data(await publicWebsite(slug)),
  read,
);
async function siteForToken(token: string) {
  const { wedding, events } = await invitationWebsiteContext(token);
  return data(await invitationWebsite(wedding, events));
}
export const siteGuest = routeWith(
  "token",
  async (_req, token) => siteForToken(token),
  read,
);
export const siteGuestByBody = endpoint(async (req) =>
  siteForToken((await parseInput(req, guestTokenInput)).token),
);
export const coverGet = endpoint(
  async (req) =>
    coverResponse(await organizerCover((await account(req)).identity.userId)),
  read,
);
export const coverPost = endpoint(async (req) => {
  const { identity } = await account(req);
  const revision = queryRevision(req);
  await uploadWebsiteCover(
    identity,
    revision,
    await readBytes(req, coverLimitBytes),
    req.headers.get("content-type") ?? "",
  );
  return data(await currentWebsite(identity.userId));
});
export const coverPublic = routeWith(
  "slug",
  async (_req, slug) => coverResponse(await publicCover(slug)),
  read,
);
export const coverGuest = endpoint(async (req) => {
  const { token } = await parseInput(req, guestTokenInput);
  const { wedding } = await invitationWebsiteContext(token);
  return coverResponse(await guestCover(wedding));
});

export const streamsGet = endpoint(async (req) => {
  const { identity } = await account(req);
  const entries = [...req.nextUrl.searchParams];
  const filters = streamQuery.safeParse(Object.fromEntries(entries));
  if (
    !filters.success ||
    new Set(entries.map(([key]) => key)).size !== entries.length
  )
    throw invalidPlanning("Check your livestream filters.");
  return NextResponse.json(await listStreams(identity.userId, filters.data));
}, read);
export const streamsPost = endpoint(async (req) =>
  data(
    await createStream(
      (await account(req)).identity,
      await parseInput(req, streamInput),
    ),
    201,
  ),
);
export const streamGet = routeWith(
  "livestreamId",
  async (req, id) =>
    data(await currentStream((await account(req)).identity.userId, id)),
  read,
);
export const streamUpdate = routeWith("livestreamId", async (req, id) =>
  data(
    await updateStream(
      (await account(req)).identity,
      id,
      await parseInput(req, streamPatch),
    ),
  ),
);
export const streamDelete = routeWith("livestreamId", async (req, id) => {
  const { identity } = await account(req);
  await removeStream(identity, id, queryRevision(req));
  return new NextResponse(null, { status: 204 });
});
