import "server-only";
import { NextResponse } from "next/server";
import { accessCookie } from "@/config/auth-config";
import { consume } from "@/server/modules/auth/auth-rate-limit";
import { authenticatedAccount } from "@/server/modules/auth/auth-service";
import { mediaStore } from "@/server/modules/media/media-store";
import { requireWeddingAccess } from "@/server/modules/weddings/wedding-access";
import { reportInput } from "@/shared/contracts/media";
import { endpoint, parseInput } from "./auth-http";

export function supportReport(organizer: boolean) {
  return endpoint(async (request) => {
    await consume("support-report", "global", 40);
    const report = await parseInput(request, reportInput);
    let weddingId;
    if (organizer) {
      const { identity } = await authenticatedAccount(
        request.cookies.get(accessCookie)?.value,
      );
      await consume("support-report", identity.userId, 5);
      weddingId = (await requireWeddingAccess(identity.userId)).wedding._id;
    }
    const { reports } = await mediaStore();
    await reports.insertOne({
      ...report,
      ...(weddingId && { weddingId }),
      status: "OPEN",
      createdAt: new Date(),
    });
    return NextResponse.json({ data: { accepted: true } }, { status: 202 });
  });
}
