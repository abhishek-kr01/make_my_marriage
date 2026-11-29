import { describe, expect, it } from "vitest";
import { classifySendFailure } from "@/server/integrations/resend/send-failure";

describe("Resend failure classification", () => {
  it("keeps test-sender and sender-domain rejection permanent and redacted", () => {
    expect(
      classifySendFailure({
        statusCode: 403,
        message:
          "You can only send testing emails to your own email address (private@example.invalid).",
      }),
    ).toEqual({
      kind: "permanent",
      code: "PROVIDER_TEST_RECIPIENT_RESTRICTED",
    });
    expect(
      classifySendFailure({
        statusCode: 403,
        message: "The domain is not verified.",
      }),
    ).toEqual({ kind: "permanent", code: "PROVIDER_SENDER_UNVERIFIED" });
  });

  it("distinguishes quota windows, rate limits, and ambiguous attempts", () => {
    expect(
      classifySendFailure({ name: "daily_quota_exceeded", statusCode: 429 })
        .kind,
    ).toBe("daily");
    expect(
      classifySendFailure({ name: "monthly_quota_exceeded", statusCode: 429 })
        .kind,
    ).toBe("permanent");
    expect(
      classifySendFailure({ name: "rate_limit_exceeded", statusCode: 429 })
        .kind,
    ).toBe("retry");
    expect(
      classifySendFailure({
        name: "invalid_idempotent_request",
        statusCode: 409,
      }).kind,
    ).toBe("uncertain");
    expect(classifySendFailure(undefined).kind).toBe("retry");
  });
});
