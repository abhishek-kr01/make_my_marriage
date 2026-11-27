import "server-only";
import { NextResponse } from "next/server";
import { accessCookie } from "@/config/auth-config";
import { authenticatedAccount } from "@/server/modules/auth/auth-service";
import { dashboardOverview } from "@/server/modules/weddings/dashboard-service";
import { requireWeddingAccess } from "@/server/modules/weddings/wedding-access";
import {
  createWedding,
  updateWeddingDate,
  weddingDto,
} from "@/server/modules/weddings/wedding-service";
import { weddingDatePatch, weddingInput } from "@/shared/contracts/wedding";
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

export const setWeddingDate = endpoint(async (request) => {
  const { identity } = await authenticatedAccount(
    request.cookies.get(accessCookie)?.value,
  );
  const { weddingDate } = await parseInput(request, weddingDatePatch);
  return NextResponse.json({
    data: await updateWeddingDate(identity, weddingDate),
  });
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
