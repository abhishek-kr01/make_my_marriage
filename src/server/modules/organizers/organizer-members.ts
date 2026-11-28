import "server-only";
import { Types, type ClientSession } from "mongoose";
import { AuthError } from "@/server/auth/auth-errors";
import type { SessionIdentity } from "@/server/auth/auth-tokens";
import { authStore } from "@/server/modules/auth/auth-store";
import { guardAccountMutation } from "@/server/modules/auth/auth-service";
import { requireWeddingAccess } from "@/server/modules/weddings/wedding-access";
import {
  weddingStore,
  type WeddingRecord,
} from "@/server/modules/weddings/wedding-store";
import type {
  OrganizerDTO,
  OrganizerRole,
  MemberStatus,
  Page,
} from "@/shared/contracts/organizers";

export function organizerId(id: string) {
  if (!/^[a-fA-F0-9]{24}$/.test(id)) throw organizerNotFound();
  return new Types.ObjectId(id);
}

export function organizerNotFound() {
  return new AuthError(
    404,
    "NOT_FOUND",
    "This organizer or invitation is unavailable.",
  );
}

export function requireAdmin(role: OrganizerRole) {
  if (role !== "ADMIN")
    throw new AuthError(
      403,
      "FORBIDDEN",
      "Only wedding Admins can make this change.",
    );
}

export async function lockWedding(
  wedding: WeddingRecord,
  session: ClientSession,
) {
  const { weddings } = await weddingStore();
  const updated = await weddings.updateOne(
    {
      _id: wedding._id,
      lifecycle: "ACTIVE",
      membershipVersion: wedding.membershipVersion,
    },
    { $inc: { membershipVersion: 1 } },
    { session },
  );
  if (!updated.matchedCount) throw organizerNotFound();
}

type Workspace = Awaited<ReturnType<typeof requireWeddingAccess>>;
export async function organizerMutation<T>(
  identity: SessionIdentity,
  admin: boolean,
  run: (access: Workspace, session: ClientSession) => Promise<T>,
) {
  const { connection } = await weddingStore();
  return connection.transaction(async (session) => {
    await guardAccountMutation(identity, session);
    const access = await requireWeddingAccess(identity.userId, session);
    if (admin) requireAdmin(access.membership.role);
    await lockWedding(access.wedding, session);
    return run(access, session);
  });
}

type Member = Parameters<typeof memberDto>[0];
function memberDto(
  member: {
    _id: Types.ObjectId;
    userId: Types.ObjectId;
    role: OrganizerRole;
    status: MemberStatus;
    relationshipLabel?: string | null;
    joinedAt: Date;
    createdAt: Date;
    updatedAt: Date;
  },
  user?: { name: string; email: string },
): OrganizerDTO {
  return {
    id: member._id.toString(),
    userId: member.userId.toString(),
    name: user?.name ?? "Organizer",
    email: user?.email ?? "",
    role: member.role,
    status: member.status,
    relationshipLabel: member.relationshipLabel ?? undefined,
    joinedAt: member.joinedAt.toISOString(),
    createdAt: member.createdAt.toISOString(),
    updatedAt: member.updatedAt.toISOString(),
  };
}

export function pageOf<T>(
  data: T[],
  page: number,
  limit: number,
  total: number,
): Page<T> {
  return {
    data,
    meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
  };
}

export async function listOrganizers(
  userId: string,
  {
    status,
    page,
    limit,
  }: { status: MemberStatus; page: number; limit: number },
) {
  const { wedding, membership } = await requireWeddingAccess(userId);
  if (status !== "ACTIVE") requireAdmin(membership.role);
  const { memberships } = await weddingStore();
  const { users } = await authStore();
  const filter = { weddingId: wedding._id, status };
  const [members, total] = await Promise.all([
    memberships
      .find(filter)
      .sort({ joinedAt: 1, _id: 1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    memberships.countDocuments(filter),
  ]);
  const profiles = await users
    .find({ _id: { $in: members.map((member) => member.userId) } })
    .select("name email")
    .lean();
  const byId = new Map(profiles.map((user) => [user._id.toString(), user]));
  return pageOf(
    members.map((member) =>
      memberDto(member, byId.get(member.userId.toString())),
    ),
    page,
    limit,
    total,
  );
}

export async function hasAnotherAdmin(
  weddingId: Types.ObjectId,
  memberId: Types.ObjectId,
  session: ClientSession | null = null,
) {
  const { memberships } = await weddingStore();
  const { users } = await authStore();
  const others = await memberships
    .distinct("userId", {
      weddingId,
      status: "ACTIVE",
      role: "ADMIN",
      _id: { $ne: memberId },
      accessHeldAt: { $exists: false },
    })
    .session(session);
  return Boolean(
    await users
      .exists({ _id: { $in: others }, status: "ACTIVE" })
      .session(session),
  );
}

async function preserveAdmin(
  weddingId: Types.ObjectId,
  member: Member,
  session: ClientSession,
) {
  if (
    member.role === "ADMIN" &&
    !(await hasAnotherAdmin(weddingId, member._id, session))
  ) {
    throw new AuthError(
      409,
      "LAST_ADMIN",
      "This wedding needs an Admin. Promote another organizer before making this change.",
    );
  }
}

export function editOrganizer(
  identity: SessionIdentity,
  id: string,
  input: { role?: OrganizerRole; relationshipLabel?: string | null },
) {
  return organizerMutation(identity, true, async ({ wedding }, session) => {
    const { memberships } = await weddingStore();
    const { users } = await authStore();
    const member = await memberships
      .findOne({
        _id: organizerId(id),
        weddingId: wedding._id,
        status: "ACTIVE",
        accessHeldAt: { $exists: false },
      })
      .session(session);
    if (!member) throw organizerNotFound();
    if (input.role === "MANAGER")
      await preserveAdmin(wedding._id, member, session);
    if (input.role) member.role = input.role;
    if (input.relationshipLabel !== undefined)
      member.relationshipLabel = input.relationshipLabel ?? undefined;
    await member.save({ session });
    const user = await users
      .findById(member.userId)
      .select("name email")
      .session(session);
    return memberDto(member, user ?? undefined);
  });
}

export function endMembership(identity: SessionIdentity, id?: string) {
  return organizerMutation(
    identity,
    id !== undefined,
    async ({ wedding, membership }, session) => {
      const { connection, memberships } = await weddingStore();
      const target = await memberships
        .findOne({
          _id: organizerId(id ?? membership.id),
          weddingId: wedding._id,
          status: "ACTIVE",
        })
        .session(session);
      if (!target) throw organizerNotFound();
      if (target.accessHeldAt) {
        throw new AuthError(
          409,
          "MEMBERSHIP_RESTRICTED",
          "This membership requires support review before it can be changed.",
        );
      }
      const isSelf = target.userId.toString() === identity.userId;
      if (target.role === "ADMIN" && !isSelf) {
        throw new AuthError(
          409,
          "ADMIN_REMOVAL",
          "Change this organizer’s role to Manager before removing them.",
        );
      }
      await preserveAdmin(wedding._id, target, session);
      target.status = isSelf ? "LEFT" : "REMOVED";
      target.endedAt = new Date();
      target.endedByUserId = new Types.ObjectId(identity.userId);
      await target.save({ session });
      await connection.db!.collection("tasks").updateMany(
        {
          weddingId: wedding._id,
          assignedMembershipId: target._id,
          status: { $in: ["PENDING", "IN_PROGRESS"] },
        },
        {
          $unset: { assignedMembershipId: "" },
          $inc: { revision: 1 },
          $currentDate: { updatedAt: true },
        },
        { session },
      );
    },
  );
}
