import "server-only";
import { NextResponse, type NextRequest } from "next/server";
import type { ZodType } from "zod";
import { accessCookie, authConfig } from "@/config/auth-config";
import { AuthError } from "@/server/auth/auth-errors";
import {
  openPlatformSession,
  operatorLifetime,
  platformCookie,
  platformSession,
} from "@/server/auth/platform-session";
import {
  platformAccounts,
  platformReports,
  platformUsage,
  platformWeddings,
  resolveReport,
  setAccountSuspension,
  setWeddingLimits,
  setWeddingSuspension,
} from "@/server/modules/platform/platform-operations";
import { passwordConfirmation } from "@/shared/contracts/auth-input";
import {
  abuseFilters,
  accountFilters,
  platformLimitsInput,
  platformUsageQuery,
  resolveAbuseInput,
  suspendInput,
  weddingFilters,
} from "@/shared/contracts/platform";
import { endpoint, parseInput } from "./auth-http";

const operator = (request: NextRequest) =>
  platformSession(
    request.cookies.get(accessCookie)?.value,
    request.cookies.get(platformCookie)?.value,
  );
function filters<T>(schema: ZodType<T>, request: NextRequest) {
  const params = [...request.nextUrl.searchParams];
  const parsed = schema.safeParse(Object.fromEntries(params));
  if (
    !parsed.success ||
    new Set(params.map(([key]) => key)).size !== params.length
  )
    throw new AuthError(
      422,
      "VALIDATION_ERROR",
      "Check the report or list filters.",
    );
  return parsed.data;
}
const data = (record: unknown) => NextResponse.json({ data: record });
const read = { mutation: false };

export const startOperatorSession = endpoint(async (request) => {
  const input = await parseInput(request, passwordConfirmation);
  const value = await openPlatformSession(
    request.cookies.get(accessCookie)?.value,
    input.currentPassword,
  );
  const response = new NextResponse(null, { status: 204 });
  response.cookies.set(platformCookie, value, {
    path: "/",
    httpOnly: true,
    secure: authConfig().origin.startsWith("https:"),
    sameSite: "strict",
    maxAge: operatorLifetime,
  });
  return response;
});
export const endOperatorSession = endpoint(async () => {
  const response = new NextResponse(null, { status: 204 });
  response.cookies.set(platformCookie, "", {
    path: "/",
    httpOnly: true,
    sameSite: "strict",
    expires: new Date(0),
  });
  return response;
});

export const listAccounts = endpoint(async (request) => {
  await operator(request);
  return NextResponse.json(
    await platformAccounts(filters(accountFilters, request)),
  );
}, read);
export const listWeddings = endpoint(async (request) => {
  await operator(request);
  return NextResponse.json(
    await platformWeddings(filters(weddingFilters, request)),
  );
}, read);
export const listReports = endpoint(async (request) => {
  await operator(request);
  return NextResponse.json(
    await platformReports(filters(abuseFilters, request)),
  );
}, read);
export const getUsage = endpoint(async (request) => {
  await operator(request);
  const { from, to } = filters(platformUsageQuery, request);
  return data(await platformUsage(from, to));
}, read);

type RouteContext<T extends Record<string, string>> = { params: Promise<T> };
export function accountSuspension(suspended: boolean) {
  return (request: NextRequest, context: RouteContext<{ userId: string }>) =>
    endpoint(async (req) => {
      const actor = await operator(req);
      const { userId } = await context.params;
      const input = suspended
        ? await parseInput(req, suspendInput)
        : await parseInput(req, passwordConfirmation);
      return data(
        await setAccountSuspension(actor, { id: userId, suspended, ...input }),
      );
    })(request);
}
export function weddingSuspension(suspended: boolean) {
  return (request: NextRequest, context: RouteContext<{ weddingId: string }>) =>
    endpoint(async (req) => {
      const actor = await operator(req);
      const { weddingId } = await context.params;
      const input = suspended
        ? await parseInput(req, suspendInput)
        : await parseInput(req, passwordConfirmation);
      return data(
        await setWeddingSuspension(actor, {
          id: weddingId,
          suspended,
          ...input,
        }),
      );
    })(request);
}
export function patchPlatformLimits(
  request: NextRequest,
  context: RouteContext<{ weddingId: string }>,
) {
  return endpoint(async (req) => {
    const actor = await operator(req);
    const { weddingId } = await context.params;
    return data(
      await setWeddingLimits(
        actor,
        weddingId,
        await parseInput(req, platformLimitsInput),
      ),
    );
  })(request);
}
export function patchAbuseReport(
  request: NextRequest,
  context: RouteContext<{ reportId: string }>,
) {
  return endpoint(async (req) => {
    const actor = await operator(req);
    const { reportId } = await context.params;
    return data(
      await resolveReport(
        actor,
        reportId,
        await parseInput(req, resolveAbuseInput),
      ),
    );
  })(request);
}
