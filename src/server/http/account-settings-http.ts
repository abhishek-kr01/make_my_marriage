import "server-only";
import { NextResponse } from "next/server";
import { accessCookie } from "@/config/auth-config";
import { requestAccountDeletion } from "@/server/jobs/lifecycle-cleanup";
import {
  profileDto,
  updateProfile,
} from "@/server/modules/auth/account-settings";
import { authenticatedAccount } from "@/server/modules/auth/auth-service";
import {
  deleteAccountInput,
  profilePatch,
} from "@/shared/contracts/auth-input";
import { endpoint, parseInput, setSessionCookies } from "./auth-http";

export const profileGet = endpoint(
  async (request) => {
    const { user } = await authenticatedAccount(
      request.cookies.get(accessCookie)?.value,
    );
    return NextResponse.json({ data: await profileDto(user) });
  },
  { mutation: false },
);

export const profileEdit = endpoint(async (request) => {
  const { identity } = await authenticatedAccount(
    request.cookies.get(accessCookie)?.value,
  );
  return NextResponse.json({
    data: await updateProfile(
      identity,
      await parseInput(request, profilePatch),
    ),
  });
});

export const accountDelete = endpoint(async (request) => {
  const { identity } = await authenticatedAccount(
    request.cookies.get(accessCookie)?.value,
  );
  const input = await parseInput(request, deleteAccountInput);
  await requestAccountDeletion(identity, input.currentPassword);
  return setSessionCookies(
    NextResponse.json({ data: { state: "ACCEPTED" } }, { status: 202 }),
  );
});
