import "server-only";
import { NextResponse } from "next/server";
import { accessCookie } from "@/config/auth-config";
import { authenticatedAccount } from "@/server/modules/auth/auth-service";
import { requestWeddingDeletion } from "@/server/jobs/lifecycle-cleanup";
import { deleteWeddingInput } from "@/shared/contracts/auth-input";
import { dashboardOverview } from "@/server/modules/weddings/dashboard-service";
import { requireWeddingAccess } from "@/server/modules/weddings/wedding-access";
import {
  completeWedding,
  createWedding,
  updateWedding,
  updateWeddingSettings,
  weddingDto,
} from "@/server/modules/weddings/wedding-service";
import {
  weddingInput,
  weddingPatch,
  weddingSettingsPatch,
} from "@/shared/contracts/wedding";
import { endpoint, parseInput } from "./auth-http";

export const create = endpoint(async (request) => {
  const { identity } = await authenticatedAccount(
    request.cookies.get(accessCookie)?.value,
  );
  const input = await parseInput(request, weddingInput);
  return NextResponse.json(
    { data: await createWedding(identity, input) },
    { status: 201 },
  );
});

export const current = endpoint(
  async (request) => {
    const { user } = await authenticatedAccount(
      request.cookies.get(accessCookie)?.value,
    );
    const { wedding } = await requireWeddingAccess(user._id);
    return NextResponse.json({ data: weddingDto(wedding) });
  },
  { mutation: false },
);

export const patchWedding = endpoint(async (request) => {
  const { identity } = await authenticatedAccount(
    request.cookies.get(accessCookie)?.value,
  );
  const input = await parseInput(request, weddingPatch);
  return NextResponse.json({
    data: await updateWedding(identity, input),
  });
});

export const patchSettings = endpoint(async (request) => {
  const { identity } = await authenticatedAccount(
    request.cookies.get(accessCookie)?.value,
  );
  const input = await parseInput(request, weddingSettingsPatch);
  return NextResponse.json({
    data: await updateWeddingSettings(identity, input),
  });
});

export const complete = endpoint(async (request) => {
  const { identity } = await authenticatedAccount(
    request.cookies.get(accessCookie)?.value,
  );
  return NextResponse.json({ data: await completeWedding(identity) });
});

export const weddingDelete = endpoint(async (request) => {
  const { identity } = await authenticatedAccount(
    request.cookies.get(accessCookie)?.value,
  );
  const input = await parseInput(request, deleteWeddingInput);
  await requestWeddingDeletion(identity, input.currentPassword);
  return NextResponse.json({ data: { state: "ACCEPTED" } }, { status: 202 });
});

export const dashboard = endpoint(
  async (request) => {
    const { user } = await authenticatedAccount(
      request.cookies.get(accessCookie)?.value,
    );
    const { wedding } = await requireWeddingAccess(user._id);
    return NextResponse.json({ data: await dashboardOverview(wedding) });
  },
  { mutation: false },
);
