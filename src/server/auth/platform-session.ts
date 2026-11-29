import "server-only";
import { jwtVerify, SignJWT } from "jose";
import { authConfig } from "@/config/auth-config";
import { verifyCurrentPassword } from "@/server/modules/auth/account-settings";
import { authenticatedAccount } from "@/server/modules/auth/auth-service";
import { AuthError } from "./auth-errors";
import type { SessionIdentity } from "./auth-tokens";

export const platformCookie = "mmm_operator";
export const operatorLifetime = 10 * 60;
const audience = "mmm-operator";
const type = "mmm-operator+jwt";

function forbidden() {
  return new AuthError(
    403,
    "OPERATOR_REQUIRED",
    "Operator authorization is required.",
  );
}
async function baseAccount(access: string | undefined) {
  const account = await authenticatedAccount(access);
  if (account.user.platformRole !== "OPERATOR") throw forbidden();
  return account.identity;
}

export async function openPlatformSession(
  access: string | undefined,
  password: string,
) {
  const identity = await baseAccount(access);
  await verifyCurrentPassword(identity, password);
  const config = authConfig();
  return new SignJWT({ sid: identity.sessionId, version: identity.authVersion })
    .setProtectedHeader({ alg: "HS256", typ: type })
    .setIssuer(config.origin)
    .setAudience(audience)
    .setSubject(identity.userId)
    .setIssuedAt()
    .setExpirationTime(Math.floor(Date.now() / 1000) + operatorLifetime)
    .sign(config.accessKey);
}

export async function platformSession(
  access: string | undefined,
  token: string | undefined,
): Promise<SessionIdentity> {
  const identity = await baseAccount(access);
  if (!token || token.length > 2048) throw forbidden();
  const { origin, accessKey } = authConfig();
  const result = await jwtVerify(token, accessKey, {
    issuer: origin,
    audience,
    typ: type,
    algorithms: ["HS256"],
    requiredClaims: ["exp", "iat", "sub", "sid", "version"],
  }).catch(() => {
    throw forbidden();
  });
  if (
    result.payload.sub !== identity.userId ||
    result.payload.sid !== identity.sessionId ||
    result.payload.version !== identity.authVersion
  )
    throw forbidden();
  return identity;
}
