import "server-only";
import { after, NextResponse, type NextRequest } from "next/server";
import type { ZodType } from "zod";
import { accessCookie } from "@/config/auth-config";
import { authenticatedAccount } from "@/server/modules/auth/auth-service";
import { consume } from "@/server/modules/auth/auth-rate-limit";
import { requireWeddingAccess } from "@/server/modules/weddings/wedding-access";
import { invalidPlanning } from "@/server/modules/planning/planning-read";
import { planningId } from "@/server/modules/planning/planning-store";
import {
  cancelCampaign,
  createCampaign,
  getCampaign,
  listCampaigns,
  listGuestMail,
  previewCampaign,
  retryCampaign,
} from "@/server/modules/guests/guest-campaigns";
import { processGuestDelivery } from "@/server/jobs/guest-delivery";
import {
  campaignInput,
  campaignQuery,
  deliveryQuery,
  retryDeliveryInput,
} from "@/shared/contracts/guest-mail";
import { endpoint, parseInput } from "./auth-http";

const account = (req: NextRequest) =>
  authenticatedAccount(req.cookies.get(accessCookie)?.value);
const data = (value: unknown, status = 200) =>
  NextResponse.json({ data: value }, { status });
function query<T>(req: NextRequest, schema: ZodType<T>) {
  const entries = [...req.nextUrl.searchParams];
  const result = schema.safeParse(Object.fromEntries(entries));
  if (
    !result.success ||
    new Set(entries.map(([key]) => key)).size !== entries.length
  )
    throw invalidPlanning("Check the filters.");
  return result.data;
}
type Params = { params: Promise<{ campaignId: string }> };
function campaignRoute(
  action: (req: NextRequest, id: string) => Promise<NextResponse>,
  mutation = true,
) {
  return (req: NextRequest, context: Params) =>
    endpoint(
      async (request) => action(request, (await context.params).campaignId),
      { mutation },
    )(req);
}
function kick(
  id: Parameters<typeof processGuestDelivery>[0],
  weddingId: Parameters<typeof processGuestDelivery>[1],
) {
  after(async () => {
    try {
      await processGuestDelivery(id, weddingId);
    } catch (error) {
      console.error("Guest delivery deferred", {
        error: error instanceof Error ? error.name : "UnknownError",
      });
    }
  });
}
export const preview = endpoint(async (req) => {
  const { identity } = await account(req);
  return data(
    await previewCampaign(
      identity.userId,
      await parseInput(req, campaignInput, 65536),
    ),
  );
});
export const create = endpoint(async (req) => {
  const { identity } = await account(req);
  const key = req.headers.get("Idempotency-Key");
  if (!key || !/^[a-zA-Z0-9._-]{1,128}$/.test(key))
    throw invalidPlanning("An Idempotency-Key is required.");
  await consume("guest-campaign-create", identity.userId, 12);
  const campaign = await createCampaign(
    identity,
    await parseInput(req, campaignInput, 65536),
    key,
  );
  kick(campaign.id, campaign.weddingId);
  return data(campaign.dto, 202);
});
export const list = endpoint(
  async (req) => {
    const { identity } = await account(req);
    return NextResponse.json(
      await listCampaigns(identity.userId, query(req, campaignQuery)),
    );
  },
  { mutation: false },
);
export const details = campaignRoute(async (req, id) => {
  const { identity } = await account(req);
  return data(await getCampaign(identity.userId, id));
}, false);
export const deliveries = campaignRoute(async (req, id) => {
  const { identity } = await account(req);
  return NextResponse.json(
    await listGuestMail(
      identity.userId,
      { campaignId: id },
      query(req, deliveryQuery),
    ),
  );
}, false);
export const continueCampaign = campaignRoute(async (req, id) => {
  const { identity } = await account(req);
  const { wedding } = await requireWeddingAccess(identity.userId);
  await consume("guest-campaign-continue", wedding._id.toString(), 12);
  const campaign = await getCampaign(identity.userId, id);
  kick(planningId(id), wedding._id);
  return data(campaign, 202);
});
export const retry = campaignRoute(async (req, id) => {
  const { identity } = await account(req);
  const result = await retryCampaign(
    identity,
    id,
    (await parseInput(req, retryDeliveryInput)).deliveryIds,
  );
  kick(result.id, result.weddingId);
  return data(await getCampaign(identity.userId, id), 202);
});
export const cancel = campaignRoute(async (req, id) => {
  const { identity } = await account(req);
  return data(await cancelCampaign(identity, id), 202);
});
export async function guestHistory(
  req: NextRequest,
  context: { params: Promise<{ guestId: string }> },
) {
  return endpoint(
    async (request) => {
      const { identity } = await account(request);
      return NextResponse.json(
        await listGuestMail(
          identity.userId,
          { guestId: (await context.params).guestId },
          query(request, deliveryQuery),
        ),
      );
    },
    { mutation: false },
  )(req);
}
