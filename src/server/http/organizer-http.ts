import "server-only";
import { after, NextResponse, type NextRequest } from "next/server";
import type { ZodType } from "zod";
import { accessCookie } from "@/config/auth-config";
import { AuthError } from "@/server/auth/auth-errors";
import { authenticatedAccount } from "@/server/modules/auth/auth-service";
import { acceptInvitation } from "@/server/modules/organizers/accept-organizer";
import {
  cancelInvitation,
  previewInvitation,
  listInvitations,
  sendInvitation,
} from "@/server/modules/organizers/organizer-invitations";
import {
  editOrganizer,
  endMembership,
  listOrganizers,
} from "@/server/modules/organizers/organizer-members";
import { processOrganizerDelivery } from "@/server/jobs/organizer-delivery";
import {
  acceptOrganizerInput,
  editOrganizerInput,
  invitationListInput,
  invitationPreviewInput,
  inviteOrganizerInput,
  leaveOrganizerInput,
  memberListInput,
} from "@/shared/contracts/organizers";
import { endpoint, parseInput, setSessionCookies } from "./auth-http";

function authenticate(request: NextRequest) {
  return authenticatedAccount(request.cookies.get(accessCookie)?.value);
}

function listInput<T>(request: NextRequest, schema: ZodType<T>) {
  const entries = [...request.nextUrl.searchParams];
  const result = schema.safeParse(Object.fromEntries(entries));
  if (
    new Set(entries.map(([key]) => key)).size !== entries.length ||
    !result.success
  ) {
    throw new AuthError(
      422,
      "VALIDATION_ERROR",
      "Check the filter or page and try again.",
    );
  }
  return result.data;
}

type Parameter<K extends string> = { params: Promise<Record<K, string>> };

export const getOrganizers = endpoint(
  async (request) => {
    const { identity } = await authenticate(request);
    return NextResponse.json(
      await listOrganizers(
        identity.userId,
        listInput(request, memberListInput),
      ),
    );
  },
  { mutation: false },
);

export const getInvitations = endpoint(
  async (request) => {
    const { identity } = await authenticate(request);
    return NextResponse.json(
      await listInvitations(
        identity.userId,
        listInput(request, invitationListInput),
      ),
    );
  },
  { mutation: false },
);

async function queue(request: NextRequest, invitationId?: string) {
  const { identity } = await authenticate(request);
  const { data, jobId } = await sendInvitation(
    identity,
    invitationId ?? (await parseInput(request, inviteOrganizerInput)),
  );
  after(async () => {
    try {
      await processOrganizerDelivery(jobId);
    } catch (error) {
      console.error("Organizer email delivery deferred", {
        error: error instanceof Error ? error.name : "UnknownError",
      });
    }
  });
  return NextResponse.json({ data }, { status: invitationId ? 200 : 201 });
}

export const postInvitation = endpoint((request) => queue(request));

export async function resendInvitation(
  request: NextRequest,
  context: Parameter<"invitationId">,
) {
  return endpoint(async (req) =>
    queue(req, (await context.params).invitationId),
  )(request);
}

export async function revokeInvitation(
  request: NextRequest,
  context: Parameter<"invitationId">,
) {
  return endpoint(async (req) => {
    const { identity } = await authenticate(req);
    return NextResponse.json({
      data: await cancelInvitation(
        identity,
        (await context.params).invitationId,
      ),
    });
  })(request);
}

export async function getInvitationPreview(
  request: NextRequest,
  context: Parameter<"token">,
) {
  return endpoint(
    async () =>
      NextResponse.json({
        data: await previewInvitation((await context.params).token),
      }),
    { mutation: false },
  )(request);
}

export const postInvitationPreview = endpoint(async (request) => {
  const { token } = await parseInput(request, invitationPreviewInput);
  return NextResponse.json({ data: await previewInvitation(token) });
});

export const postAcceptance = endpoint(async (request) => {
  const { me, tokens } = await acceptInvitation(
    request.cookies.get(accessCookie)?.value,
    await parseInput(request, acceptOrganizerInput),
  );
  const response = NextResponse.json({ data: me });
  return tokens ? setSessionCookies(response, tokens) : response;
});

export async function patchOrganizer(
  request: NextRequest,
  context: Parameter<"membershipId">,
) {
  return endpoint(async (req) => {
    const { identity } = await authenticate(req);
    return NextResponse.json({
      data: await editOrganizer(
        identity,
        (await context.params).membershipId,
        await parseInput(req, editOrganizerInput),
      ),
    });
  })(request);
}

export async function deleteOrganizer(
  request: NextRequest,
  context: Parameter<"membershipId">,
) {
  return endpoint(async (req) => {
    const { identity } = await authenticate(req);
    await endMembership(identity, (await context.params).membershipId);
    return new NextResponse(null, { status: 204 });
  })(request);
}

export const postLeave = endpoint(async (request) => {
  const { identity } = await authenticate(request);
  await parseInput(request, leaveOrganizerInput);
  await endMembership(identity);
  return new NextResponse(null, { status: 204 });
});
