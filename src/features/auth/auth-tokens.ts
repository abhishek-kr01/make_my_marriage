import "server-only";
import { createHash } from "node:crypto";
import { errors, jwtVerify, SignJWT } from "jose";
import { accessLifetime, authConfig } from "./auth-config";
import { AuthError, sessionRequired } from "./auth-errors";

type TokenPurpose = "access" | "refresh";
const objectIdPattern = /^[a-f0-9]{24}$/;
const algorithm = "HS256";

export type SessionIdentity = {
  userId: string;
  sessionId: string;
  authVersion: number;
};

export type SessionTokens = {
  accessToken: string;
  refreshToken: string;
  accessExpiresAt: Date;
  expiresAt: Date;
};

export function tokenDigest(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

export async function signSession(
  identity: SessionIdentity,
  generation: number,
  expiresAt: Date,
): Promise<SessionTokens> {
  const config = authConfig();
  const now = Math.floor(Date.now() / 1000);
  const accessExpiry = Math.min(
    now + accessLifetime,
    Math.floor(expiresAt.getTime() / 1000),
  );
  const { userId, sessionId, authVersion } = identity;

  function sign(purpose: TokenPurpose, expiry: number) {
    return new SignJWT({
      sessionId,
      authVersion,
      ...(purpose === "refresh" ? { generation } : {}),
    })
      .setProtectedHeader({ alg: algorithm, typ: `mmm-${purpose}+jwt` })
      .setIssuer(config.origin)
      .setAudience(`mmm-${purpose}`)
      .setSubject(userId)
      .setIssuedAt(now)
      .setExpirationTime(expiry)
      .sign(purpose === "access" ? config.accessKey : config.refreshKey);
  }

  const [accessToken, refreshToken] = await Promise.all([
    sign("access", accessExpiry),
    sign("refresh", Math.floor(expiresAt.getTime() / 1000)),
  ]);
  return {
    accessToken,
    refreshToken,
    accessExpiresAt: new Date(accessExpiry * 1000),
    expiresAt,
  };
}

export async function readToken(
  value: string | undefined,
  purpose: TokenPurpose,
) {
  if (!value || value.length > 2048) throw sessionRequired();
  const config = authConfig();
  const options = {
    algorithms: [algorithm],
    issuer: config.origin,
    audience: `mmm-${purpose}`,
    typ: `mmm-${purpose}+jwt`,
    requiredClaims: ["sub", "iat", "exp", "sessionId", "authVersion"],
  };
  const result = await jwtVerify(
    value,
    purpose === "access" ? config.accessKey : config.refreshKey,
    options,
  ).catch((error: unknown) => {
    if (purpose === "access" && error instanceof errors.JWTExpired) {
      throw new AuthError(
        401,
        "ACCESS_EXPIRED",
        "Your session needs refreshing.",
      );
    }
    if (error instanceof errors.JOSEError) throw sessionRequired();
    throw error;
  });

  const { sub, sessionId, authVersion, generation } = result.payload;
  if (
    !sub ||
    !objectIdPattern.test(sub) ||
    typeof sessionId !== "string" ||
    !objectIdPattern.test(sessionId) ||
    typeof authVersion !== "number" ||
    !Number.isSafeInteger(authVersion) ||
    authVersion < 0 ||
    (purpose === "refresh" &&
      (typeof generation !== "number" ||
        !Number.isSafeInteger(generation) ||
        generation < 0))
  ) {
    throw sessionRequired();
  }
  return { userId: sub, sessionId, authVersion, generation };
}
