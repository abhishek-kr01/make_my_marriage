import "server-only";
import { NextResponse, type NextRequest } from "next/server";
import type { ZodType } from "zod";
import { accessCookie } from "@/config/auth-config";
import { authenticatedAccount } from "@/server/modules/auth/auth-service";
import { requireWeddingAccess } from "@/server/modules/weddings/wedding-access";
import {
  expenseSummary,
  getPlanning,
  invalidPlanning,
  listPlanning,
  readCalendar,
  type PlanningFilters,
} from "@/server/modules/planning/planning-read";
import {
  applyChecklist,
  deletePlanning,
  eventDependencies,
  writePlanning,
} from "@/server/modules/planning/planning-write";
import { checklistTemplates } from "@/shared/contracts/checklists";
import {
  calendarQuery,
  checklistInput,
  expenseFilters,
  planningCreate,
  planningPatch,
  planningQuery,
  revisionQuery,
  type PlanningKind,
} from "@/shared/contracts/planning";
import { endpoint, parseInput } from "./auth-http";

function account(req: NextRequest) {
  return authenticatedAccount(req.cookies.get(accessCookie)?.value);
}

function query<T>(req: NextRequest, schema: ZodType<T>) {
  const pairs = [...req.nextUrl.searchParams];
  const result = schema.safeParse(Object.fromEntries(pairs));
  if (
    !result.success ||
    new Set(pairs.map(([key]) => key)).size !== pairs.length
  )
    throw invalidPlanning("Check the filters or revision and try again.");
  return result.data;
}

type Params = { params: Promise<{ id: string }> };
export function planningCollection(kind: PlanningKind) {
  return {
    GET: endpoint(
      async (req) => {
        const { identity } = await account(req);
        return NextResponse.json(
          await listPlanning(
            kind,
            identity.userId,
            query<PlanningFilters>(req, planningQuery[kind]),
          ),
        );
      },
      { mutation: false },
    ),
    POST: endpoint(async (req) => {
      const { identity } = await account(req);
      const data = await writePlanning(
        kind,
        identity,
        await parseInput<Record<string, unknown>>(req, planningCreate[kind]),
      );
      return NextResponse.json({ data }, { status: 201 });
    }),
  };
}

export function planningResource(kind: PlanningKind) {
  return {
    GET: (request: NextRequest, context: Params) =>
      endpoint(
        async (req) => {
          const { identity } = await account(req);
          return NextResponse.json({
            data: await getPlanning(
              kind,
              identity.userId,
              (await context.params).id,
            ),
          });
        },
        { mutation: false },
      )(request),
    PATCH: (request: NextRequest, context: Params) =>
      endpoint(async (req) => {
        const { identity } = await account(req);
        const data = await writePlanning(
          kind,
          identity,
          await parseInput<Record<string, unknown>>(req, planningPatch[kind]),
          (await context.params).id,
        );
        return NextResponse.json({ data });
      })(request),
    DELETE: (request: NextRequest, context: Params) =>
      endpoint(async (req) => {
        const { identity } = await account(req);
        const { expectedRevision, detach } = query(req, revisionQuery);
        if (kind !== "events" && detach !== undefined)
          throw invalidPlanning("This record does not accept a detach flag.");
        await deletePlanning(
          kind,
          identity,
          (await context.params).id,
          expectedRevision,
          detach,
        );
        return new NextResponse(null, { status: 204 });
      })(request),
  };
}

export const calendarGet = endpoint(
  async (req) => {
    const { identity } = await account(req);
    const { from, to } = query(req, calendarQuery);
    return NextResponse.json({
      data: await readCalendar(identity.userId, from, to),
    });
  },
  { mutation: false },
);

export const summaryGet = endpoint(
  async (req) => {
    const { identity } = await account(req);
    return NextResponse.json({
      data: await expenseSummary(identity.userId, query(req, expenseFilters)),
    });
  },
  { mutation: false },
);

export function dependenciesGet(request: NextRequest, context: Params) {
  return endpoint(
    async (req) => {
      const { user } = await account(req);
      const { wedding } = await requireWeddingAccess(user._id);
      return NextResponse.json({
        data: await eventDependencies(wedding._id, (await context.params).id),
      });
    },
    { mutation: false },
  )(request);
}

export const templatesGet = endpoint(
  async (req) => {
    const { user } = await account(req);
    await requireWeddingAccess(user._id);
    return NextResponse.json({ data: checklistTemplates });
  },
  { mutation: false },
);

export function templateApply(
  request: NextRequest,
  context: { params: Promise<{ templateKey: string }> },
) {
  return endpoint(async (req) => {
    const { identity } = await account(req);
    const key = req.headers.get("Idempotency-Key");
    if (!key || !/^[a-zA-Z0-9._-]{1,128}$/.test(key))
      throw invalidPlanning("An Idempotency-Key header is required.");
    const { itemKeys, eventId } = await parseInput(req, checklistInput);
    return NextResponse.json({
      data: await applyChecklist(
        identity,
        (await context.params).templateKey,
        itemKeys,
        eventId,
      ),
    });
  })(request);
}
