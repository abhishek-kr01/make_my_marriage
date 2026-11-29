type ProviderFailure = {
  name?: string;
  statusCode?: number | null;
  message?: string;
};

export function classifySendFailure(error: ProviderFailure | undefined) {
  const status = error?.statusCode;
  switch (error?.name) {
    case "daily_quota_exceeded":
      return { kind: "daily", code: "PROVIDER_DAILY_QUOTA" } as const;
    case "monthly_quota_exceeded":
      return { kind: "permanent", code: "PROVIDER_MONTHLY_QUOTA" } as const;
    case "invalid_idempotent_request":
      return {
        kind: "uncertain",
        code: "PROVIDER_IDEMPOTENCY_CONFLICT",
      } as const;
    case "concurrent_idempotent_requests":
      return { kind: "retry", code: "PROVIDER_REQUEST_PENDING" } as const;
    case "rate_limit_exceeded":
      return { kind: "retry", code: "PROVIDER_RATE_LIMIT" } as const;
  }
  if (!status || status >= 500)
    return { kind: "retry", code: "PROVIDER_UNCONFIRMED" } as const;
  if (status === 429)
    return { kind: "retry", code: "PROVIDER_RATE_LIMIT" } as const;
  if (
    status === 403 &&
    /only send testing emails to your own email/i.test(error?.message ?? "")
  )
    return {
      kind: "permanent",
      code: "PROVIDER_TEST_RECIPIENT_RESTRICTED",
    } as const;
  if (status === 403 && /domain is not verified/i.test(error?.message ?? ""))
    return { kind: "permanent", code: "PROVIDER_SENDER_UNVERIFIED" } as const;
  if (status === 401 || status === 403)
    return { kind: "permanent", code: "PROVIDER_ACCESS_DENIED" } as const;
  return { kind: "permanent", code: "PROVIDER_REJECTED" } as const;
}
