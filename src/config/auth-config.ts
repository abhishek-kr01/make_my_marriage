import "server-only";
import { authUnavailable } from "@/server/auth/auth-errors";

export const accessLifetime = 15 * 60;
export const sessionLifetime = 7 * 24 * 60 * 60;
export const accessCookie = "mmm_access";
export const refreshCookie = "mmm_refresh";
export const authApiPath = "/api/v1/auth";

export function authConfig() {
  const { APP_ORIGIN, AUTH_ACCESS_SECRET, AUTH_REFRESH_SECRET } = process.env;
  let origin: URL;
  try {
    origin = new URL(APP_ORIGIN ?? "");
  } catch {
    throw authUnavailable();
  }

  if (
    !["http:", "https:"].includes(origin.protocol) ||
    origin.origin !== APP_ORIGIN ||
    !AUTH_ACCESS_SECRET ||
    !AUTH_REFRESH_SECRET ||
    Buffer.byteLength(AUTH_ACCESS_SECRET) < 32 ||
    Buffer.byteLength(AUTH_REFRESH_SECRET) < 32 ||
    AUTH_ACCESS_SECRET === AUTH_REFRESH_SECRET
  ) {
    throw authUnavailable();
  }

  return {
    origin: origin.origin,
    accessKey: Buffer.from(AUTH_ACCESS_SECRET),
    refreshKey: Buffer.from(AUTH_REFRESH_SECRET),
  };
}
