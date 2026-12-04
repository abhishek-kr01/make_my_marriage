import { NextResponse } from "next/server";
import { accessCookie } from "@/config/auth-config";
import { endpoint, parseInput } from "@/server/http/auth-http";
import { authenticatedAccount } from "@/server/modules/auth/auth-service";
import { discoverVendors } from "@/server/modules/planning/vendor-discovery";
import { placeSearchInput } from "@/shared/contracts/place-discovery";

export const POST = endpoint(async (request) => {
  const { identity } = await authenticatedAccount(
    request.cookies.get(accessCookie)?.value,
  );
  const input = await parseInput(request, placeSearchInput);
  return NextResponse.json(
    { data: await discoverVendors(identity, input) },
    { headers: { "Cache-Control": "private, no-store" } },
  );
});
