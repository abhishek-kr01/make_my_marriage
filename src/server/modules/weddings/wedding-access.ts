import "server-only";
import type { ClientSession, Types } from "mongoose";
import { AuthError } from "@/server/auth/auth-errors";
import type { MeDTO } from "@/shared/contracts/account-dto";
import {
  weddingStore,
  withinWeddingRetention,
  type WeddingRecord,
} from "./wedding-store";

type OpenWorkspace = {
  kind: "ready";
  membership: NonNullable<MeDTO["membership"]>;
  wedding: WeddingRecord;
};
type WeddingAccess = OpenWorkspace | { kind: "new" | "unavailable" };

export async function weddingAccess(
  userId: string | Types.ObjectId,
  session: ClientSession | null = null,
): Promise<WeddingAccess> {
  const { memberships, weddings } = await weddingStore();
  const member = await memberships
    .findOne({ userId, status: "ACTIVE" })
    .session(session)
    .lean();
  if (!member) return { kind: "new" };
  if (member.accessHeldAt) return { kind: "unavailable" };

  const wedding = await weddings
    .findOne({ _id: member.weddingId, lifecycle: "ACTIVE" })
    .session(session)
    .lean();
  if (!wedding || !withinWeddingRetention(wedding))
    return { kind: "unavailable" };

  return {
    kind: "ready",
    membership: {
      id: member._id.toString(),
      weddingId: wedding._id.toString(),
      weddingTitle: wedding.title,
      role: member.role,
    },
    wedding,
  };
}

export async function requireWeddingAccess(
  userId: string | Types.ObjectId,
  session?: ClientSession,
): Promise<OpenWorkspace> {
  const access = await weddingAccess(userId, session);
  if (access.kind !== "ready") {
    throw new AuthError(
      access.kind === "new" ? 404 : 403,
      access.kind === "new" ? "NOT_FOUND" : "FORBIDDEN",
      "This wedding workspace is unavailable.",
    );
  }
  return access;
}
