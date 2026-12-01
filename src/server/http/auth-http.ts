import "server-only";
import { createHash, randomUUID, timingSafeEqual } from "node:crypto";
import { after } from "next/server";
import { privateStorageAvailable } from "@/server/integrations/r2/private-storage";
import { cleanMedia, processMediaJob } from "@/server/modules/media/media-jobs";
import { processLifecycleDeletion } from "@/server/jobs/lifecycle-cleanup";
import { NextResponse, type NextRequest } from "next/server";
import type { ZodType } from "zod";
import { organizerEmailConfig } from "@/config/organizer-email-config";
import { guestEmailConfig } from "@/config/guest-email-config";
import { processGuestDelivery } from "@/server/jobs/guest-delivery";
import { optionalRecoveryConfig } from "@/config/recovery-config";
import {
  expireOrganizerInvitations,
  processOrganizerDelivery,
} from "@/server/jobs/organizer-delivery";
import {
  accessCookie,
  authApiPath,
  authConfig,
  refreshCookie,
} from "@/config/auth-config";
import {
  AuthError,
  authUnavailable,
  sessionExpired,
} from "@/server/auth/auth-errors";
import {
  checkPasswordResetInput,
  changePasswordInput,
  forgotPasswordInput,
  loginInput,
  resetPasswordInput,
  signupInput,
} from "@/shared/contracts/auth-input";
import {
  currentAccount,
  authenticatedAccount,
  logIn,
  logOut,
  refreshSession,
  signUp,
} from "@/server/modules/auth/auth-service";
import { changePassword } from "@/server/modules/auth/account-settings";
import type { SessionTokens } from "@/server/auth/auth-tokens";
import {
  checkPasswordReset,
  requestPasswordReset,
  resetPassword,
} from "@/server/modules/auth/password-recovery";
import {
  discardExpiredRecoveryDeliveries,
  processRecoveryDelivery,
} from "@/server/jobs/recovery-delivery";
import {
  reconcileRecoveryEvents,
  recordRecoveryEvent,
} from "@/server/jobs/recovery-webhook";

const maxBodyBytes = 8192;

function sameOrigin(request: NextRequest) {
  if (request.headers.get("origin") !== authConfig().origin) {
    throw new AuthError(403, "FORBIDDEN", "This request is not allowed.");
  }
}

export async function readBytes(request: NextRequest, limit: number) {
  const reader = request.body?.getReader();
  const malformed = new AuthError(
    400,
    "BAD_REQUEST",
    "The request could not be read.",
  );
  if (!reader) throw malformed;
  const data = new Uint8Array(limit);
  let used = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (used + value.length > limit) {
        await reader.cancel().catch(() => {});
        throw new AuthError(
          413,
          "PAYLOAD_TOO_LARGE",
          "The request is too large.",
        );
      }
      data.set(value, used);
      used += value.length;
    }
    return data.subarray(0, used);
  } catch (error) {
    if (error instanceof AuthError) throw error;
    throw malformed;
  } finally {
    reader.releaseLock();
  }
}

export async function readBody(request: NextRequest, limit: number) {
  const data = await readBytes(request, limit);
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(data);
  } catch {
    throw new AuthError(400, "BAD_REQUEST", "The request could not be read.");
  }
}

export async function parseInput<T>(
  request: NextRequest,
  schema: ZodType<T>,
  limit = maxBodyBytes,
) {
  if (
    request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !==
    "application/json"
  ) {
    throw new AuthError(
      415,
      "UNSUPPORTED_MEDIA_TYPE",
      "Send the request as JSON.",
    );
  }
  const payload = await readBody(request, limit);
  let input: unknown;
  try {
    input = JSON.parse(payload);
  } catch {
    throw new AuthError(400, "BAD_REQUEST", "The request could not be read.");
  }
  const result = schema.safeParse(input);
  if (!result.success) {
    throw new AuthError(
      422,
      "VALIDATION_ERROR",
      "Check the details you entered and try again.",
    );
  }
  return result.data;
}

export function setSessionCookies(
  response: NextResponse,
  tokens?: SessionTokens,
) {
  const options = {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
  };
  const expired = new Date(0);
  response.cookies.set(accessCookie, tokens?.accessToken ?? "", {
    ...options,
    path: "/",
    expires: tokens?.accessExpiresAt ?? expired,
  });
  response.cookies.set(refreshCookie, tokens?.refreshToken ?? "", {
    ...options,
    path: authApiPath,
    expires: tokens?.expiresAt ?? expired,
  });
  return response;
}

export function endpoint(
  handler: (request: NextRequest) => Promise<NextResponse>,
  { mutation = true, clearUnauthorized = false } = {},
) {
  return async (request: NextRequest) => {
    const requestId = randomUUID();
    let response: NextResponse;
    try {
      if (mutation) sameOrigin(request);
      response = await handler(request);
    } catch (error) {
      let failure: AuthError;
      if (error instanceof AuthError) {
        failure = error;
      } else {
        const name = error instanceof Error ? error.name : "UnknownError";
        console.error("Account request failed", { requestId, error: name });
        failure =
          /^(MongoNetwork|MongoServerSelection|MongooseServerSelection)/.test(
            name,
          )
            ? authUnavailable()
            : new AuthError(
                500,
                "INTERNAL_ERROR",
                "Something went wrong. Please try again.",
              );
      }
      response = NextResponse.json(
        { error: { code: failure.code, message: failure.message, requestId } },
        { status: failure.status },
      );
      if (failure.retryAfter)
        response.headers.set("Retry-After", String(failure.retryAfter));
      if (clearUnauthorized && failure.status === 401)
        setSessionCookies(response);
    }
    response.headers.set("Cache-Control", "private, no-store");
    response.headers.set("Referrer-Policy", "no-referrer");
    response.headers.set("X-Request-Id", requestId);
    return response;
  };
}

export const signup = endpoint(async (request) => {
  const { me, tokens } = await signUp(await parseInput(request, signupInput));
  return setSessionCookies(
    NextResponse.json({ data: me }, { status: 201 }),
    tokens,
  );
});

export const changeCurrentPassword = endpoint(async (request) => {
  const { identity } = await authenticatedAccount(
    request.cookies.get(accessCookie)?.value,
  );
  await changePassword(
    identity,
    await parseInput(request, changePasswordInput),
  );
  return setSessionCookies(new NextResponse(null, { status: 204 }));
});

export const login = endpoint(async (request) => {
  const { me, tokens } = await logIn(await parseInput(request, loginInput));
  return setSessionCookies(NextResponse.json({ data: me }), tokens);
});

export const refresh = endpoint(
  async (request) => {
    const { me, tokens } = await refreshSession(
      request.cookies.get(refreshCookie)?.value,
    );
    return setSessionCookies(NextResponse.json({ data: me }), tokens);
  },
  { clearUnauthorized: true },
);

export const logout = endpoint(async (request) => {
  await logOut(
    request.cookies.get(accessCookie)?.value,
    request.cookies.get(refreshCookie)?.value,
  );
  return setSessionCookies(new NextResponse(null, { status: 204 }));
});

export const me = endpoint(
  async (request) => {
    const access = request.cookies.get(accessCookie)?.value;
    const account = await currentAccount(access).catch((error: unknown) => {
      if (
        error instanceof AuthError &&
        error.code === "AUTH_REQUIRED" &&
        request.cookies.has(refreshCookie)
      ) {
        throw sessionExpired();
      }
      throw error;
    });
    return NextResponse.json({ data: account });
  },
  { mutation: false },
);

export const forgotPassword = endpoint(async (request) => {
  const { email } = await parseInput(request, forgotPasswordInput);
  const deliveryId = await requestPasswordReset(email);
  if (deliveryId)
    after(async () => {
      try {
        await processRecoveryDelivery(deliveryId);
      } catch (error) {
        console.error("Password recovery delivery deferred", {
          error: error instanceof Error ? error.name : "UnknownError",
        });
      }
    });
  return NextResponse.json({ data: { accepted: true } }, { status: 202 });
});

export const verifyResetLink = endpoint(async (request) => {
  const { token } = await parseInput(request, checkPasswordResetInput);
  await checkPasswordReset(token);
  return new NextResponse(null, { status: 204 });
});

export const submitPasswordReset = endpoint(async (request) => {
  const { token, newPassword } = await parseInput(request, resetPasswordInput);
  await resetPassword(token, newPassword);
  return setSessionCookies(new NextResponse(null, { status: 204 }));
});

export const processJobs = endpoint(
  async (request) => {
    const { CRON_SECRET } = process.env;
    if (!CRON_SECRET) throw authUnavailable();
    const digest = (value: string) =>
      createHash("sha256").update(value).digest();
    const provided = request.headers.get("authorization") ?? "";
    if (!timingSafeEqual(digest(provided), digest(`Bearer ${CRON_SECRET}`))) {
      throw new AuthError(
        401,
        "AUTH_REQUIRED",
        "This request requires authorization.",
      );
    }
    const recoveryEnabled = Boolean(optionalRecoveryConfig());
    const organizerEnabled = Boolean(organizerEmailConfig());
    const guestEnabled = Boolean(guestEmailConfig());
    const mediaEnabled = privateStorageAvailable();
    // Share the route budget with email work instead of adding time after it.
    const lifecycle = processLifecycleDeletion().then(
      (stats) => {
        if (stats.claimed) console.info("Lifecycle cleanup run", stats);
      },
      (error: unknown) => {
        console.error("Lifecycle cleanup run did not finish", {
          error: error instanceof Error ? error.name : "UnknownError",
        });
      },
    );
    after(async () => {
      const results = await Promise.allSettled([
        lifecycle,
        ...(mediaEnabled ? [processMediaJob(), cleanMedia()] : []),
      ]);
      for (const result of results) {
        if (result.status === "rejected")
          console.error("Storage or lifecycle maintenance deferred", {
            error:
              result.reason instanceof Error
                ? result.reason.name
                : "UnknownError",
          });
      }
    });
    if (recoveryEnabled) await discardExpiredRecoveryDeliveries();
    if (organizerEnabled) await expireOrganizerInvitations();
    await reconcileRecoveryEvents();
    const counts = { claimed: 0, completed: 0, deferred: 0, failed: 0 };
    const processors = [
      ...(recoveryEnabled ? [processRecoveryDelivery] : []),
      ...(organizerEnabled ? [processOrganizerDelivery] : []),
      ...(guestEnabled ? [processGuestDelivery] : []),
    ];
    for (const process of processors) {
      for (let i = 0; i < 3; i++) {
        const state = await process();
        if (!state) break;
        counts.claimed++;
        if (state === "ACCEPTED" || state === "SKIPPED") counts.completed++;
        else if (state === "PENDING") counts.deferred++;
        else counts.failed++;
      }
    }
    return NextResponse.json({ data: counts });
  },
  { mutation: false },
);

export const resendWebhook = endpoint(
  async (request) => {
    await recordRecoveryEvent(
      await readBody(request, 64 * 1024),
      request.headers,
    );
    return new NextResponse(null, { status: 204 });
  },
  { mutation: false },
);
