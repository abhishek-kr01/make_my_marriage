import "server-only";
import { NextResponse, type NextRequest } from "next/server";
import type { ZodType } from "zod";
import { accessCookie } from "@/config/auth-config";
import { authenticatedAccount } from "@/server/modules/auth/auth-service";
import { requireWeddingAccess } from "@/server/modules/weddings/wedding-access";
import { invalidPlanning } from "@/server/modules/planning/planning-read";
import { findGuest } from "@/server/modules/guests/guest-store";
import {
  createGuest,
  currentGuestDto,
  editGuest,
  guestMatches,
  guestStats,
  listGuests,
  removeGuest,
} from "@/server/modules/guests/guest-service";
import {
  invitationDetails,
  invitationLink,
  issueInvitation,
  issueInvitations,
  optOutGuest,
  overrideGuest,
  previewInvitation,
  publicInvitation,
  respondGuest,
  revokeInvitation,
} from "@/server/modules/guests/guest-invitations";
import {
  commitGuests,
  guestCsvTemplate,
  previewGuests,
} from "@/server/modules/guests/guest-import";
import {
  guestDelete,
  guestDuplicateInput,
  guestInput,
  guestPatch,
  guestQuery,
  guestReply,
  guestResponse,
  guestSelection,
  guestTokenInput,
  importGuests,
  organizerResponse,
} from "@/shared/contracts/guests";
import { endpoint, parseInput, readBody } from "./auth-http";

type Params = { params: Promise<{ guestId: string }> };
type TokenParams = { params: Promise<{ token: string }> };
const account = (req: NextRequest) =>
  authenticatedAccount(req.cookies.get(accessCookie)?.value);
async function workspace(req: NextRequest) {
  const { user } = await account(req);
  return requireWeddingAccess(user._id);
}
const data = (value: unknown, status = 200) =>
  NextResponse.json({ data: value }, { status });
const read = { mutation: false };
function query<T>(request: NextRequest, schema: ZodType<T>) {
  const supplied = [...request.nextUrl.searchParams];
  const result = schema.safeParse(Object.fromEntries(supplied));
  if (
    !result.success ||
    new Set(supplied.map(([key]) => key)).size !== supplied.length
  )
    throw invalidPlanning("Check your filters and try again.");
  return result.data;
}
function guestRoute(
  handler: (req: NextRequest, guestId: string) => Promise<NextResponse>,
  mutation = true,
) {
  return (req: NextRequest, context: Params) =>
    endpoint(
      async (request) => handler(request, (await context.params).guestId),
      { mutation },
    )(req);
}
export const guestsGet = endpoint(async (req) => {
  const { identity } = await account(req);
  return NextResponse.json(
    await listGuests(identity.userId, query(req, guestQuery)),
  );
}, read);
export const guestsPost = endpoint(async (req) => {
  const { identity } = await account(req);
  return data(
    await createGuest(identity, await parseInput(req, guestInput)),
    201,
  );
});
export const guestsDuplicates = endpoint(async (req) => {
  const { identity } = await account(req);
  return data(
    await guestMatches(
      identity.userId,
      await parseInput(req, guestDuplicateInput),
    ),
  );
});
export const statsGet = endpoint(async (req) => {
  const { identity } = await account(req);
  return data(await guestStats(identity.userId));
}, read);
export const guestGet = guestRoute(async (req, id) => {
  const { wedding } = await workspace(req);
  return data(await currentGuestDto(await findGuest(wedding._id, id), wedding));
}, false);
export const guestUpdate = guestRoute(async (req, id) => {
  const { identity } = await account(req);
  return data(await editGuest(identity, id, await parseInput(req, guestPatch)));
});
export const guestRemove = guestRoute(async (req, id) => {
  const { identity } = await account(req);
  await removeGuest(identity, id, query(req, guestDelete).expectedRevision);
  return new NextResponse(null, { status: 204 });
});
export const batchIssue = endpoint(async (req) => {
  const { identity } = await account(req);
  return data(
    await issueInvitations(
      identity,
      (await parseInput(req, guestSelection)).guestIds,
    ),
  );
});
export const invGet = guestRoute(
  async (req, id) =>
    data(await invitationDetails((await workspace(req)).wedding, id)),
  false,
);
export const invPreview = guestRoute(
  async (req, id) =>
    data(await previewInvitation((await workspace(req)).wedding, id)),
  false,
);
export const invIssue = guestRoute(async (req, id) => {
  const { identity } = await account(req);
  const result = await issueInvitation(identity, id, "issue");
  return data(result.data, result.created ? 201 : 200);
});
export const invRotate = guestRoute(async (req, id) => {
  const { identity } = await account(req);
  return data((await issueInvitation(identity, id, "rotate")).data);
});
export const invRevoke = guestRoute(async (req, id) => {
  const { identity } = await account(req);
  return data(await revokeInvitation(identity, id));
});
export const invShare = guestRoute(async (req, id) => {
  const { wedding } = await workspace(req);
  return data(await invitationLink(wedding, await findGuest(wedding._id, id)));
});
export const organizerOverride = guestRoute(async (req, id) => {
  const { identity } = await account(req);
  return data(
    await overrideGuest(identity, id, await parseInput(req, organizerResponse)),
  );
});

export async function invitationGet(req: NextRequest, params: TokenParams) {
  return endpoint(
    async () => data(await publicInvitation((await params.params).token)),
    read,
  )(req);
}
export async function invitationRsvp(req: NextRequest, params: TokenParams) {
  return endpoint(async (request) =>
    data(
      await respondGuest(
        (await params.params).token,
        await parseInput(request, guestResponse),
      ),
    ),
  )(req);
}
export async function invitationOptOut(req: NextRequest, params: TokenParams) {
  return endpoint(async () => {
    await optOutGuest((await params.params).token);
    return new NextResponse(null, { status: 204 });
  })(req);
}
export const safePreview = endpoint(async (req) =>
  data(await publicInvitation((await parseInput(req, guestTokenInput)).token)),
);
export const safeRsvp = endpoint(async (req) => {
  const { token, ...input } = await parseInput(req, guestReply);
  return data(await respondGuest(token, input));
});
export const safeOptOut = endpoint(async (req) => {
  await optOutGuest((await parseInput(req, guestTokenInput)).token);
  return new NextResponse(null, { status: 204 });
});

export const csvTemplate = endpoint(async (req) => {
  await workspace(req);
  return new NextResponse(guestCsvTemplate, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="wedding-guests.csv"',
      "X-Content-Type-Options": "nosniff",
    },
  });
}, read);
export const csvPreview = endpoint(async (req) => {
  const { identity } = await account(req);
  if (
    req.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase() !==
    "text/csv"
  )
    throw invalidPlanning("Upload a UTF-8 CSV file.");
  return data(
    await previewGuests(identity.userId, await readBody(req, 1024 * 1024)),
  );
});
export const csvCommit = endpoint(async (req) => {
  const { identity } = await account(req);
  const { rows, allowPossibleDuplicates } = await parseInput(
    req,
    importGuests,
    1024 * 1024,
  );
  const result = await commitGuests(identity, rows, allowPossibleDuplicates);
  return data(result, result.created.length ? 201 : 200);
});
