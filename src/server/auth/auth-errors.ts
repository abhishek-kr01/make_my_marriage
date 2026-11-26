import "server-only";

export class AuthError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly retryAfter?: number,
  ) {
    super(message);
  }
}

export function sessionRequired() {
  return new AuthError(401, "AUTH_REQUIRED", "Please sign in to continue.");
}

export function sessionRevoked() {
  return new AuthError(401, "SESSION_REVOKED", "Please sign in again.");
}

export function sessionExpired() {
  return new AuthError(401, "ACCESS_EXPIRED", "Your session needs refreshing.");
}

export function authUnavailable() {
  return new AuthError(
    503,
    "SERVICE_UNAVAILABLE",
    "Account services are temporarily unavailable. Please try again.",
  );
}
