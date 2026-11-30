import type { DeliveryState } from "./guest-mail";
import type { OrganizerEmailStatus } from "./organizers";

export const emailDeliveryLabels: Record<
  DeliveryState | OrganizerEmailStatus,
  string
> = {
  PENDING: "Queued",
  SENDING: "Sending",
  ACCEPTED: "Accepted by email provider",
  DELIVERED: "Delivered",
  BOUNCED: "Bounced",
  FAILED: "Delivery failed",
  SKIPPED: "Delivery skipped",
  UNKNOWN: "Delivery unconfirmed",
};

const providerFailureMessages: Record<string, string> = {
  PROVIDER_TEST_RECIPIENT_RESTRICTED:
    "The test sender can only email the provider account owner. Ask support to configure a verified sender domain.",
  PROVIDER_SENDER_UNVERIFIED:
    "The email sender domain needs verification. Ask support before retrying.",
  PROVIDER_ACCESS_DENIED:
    "The email provider rejected the application’s sending permissions. Ask support before retrying.",
  PROVIDER_DAILY_QUOTA:
    "The email provider’s daily limit has been reached. It resets at midnight UTC.",
  PROVIDER_MONTHLY_QUOTA:
    "The email provider’s monthly limit has been reached. Ask support before retrying.",
  PROVIDER_REJECTED:
    "The email provider rejected the request. Check the recipient address or contact support.",
  PROVIDER_IDEMPOTENCY_CONFLICT:
    "Delivery needs review. Contact support before sending again.",
  PROVIDER_UNCONFIRMED:
    "The provider did not confirm delivery. Contact support before sending again.",
  PROVIDER_REQUEST_PENDING: "The provider is still processing this request.",
  PROVIDER_RATE_LIMIT:
    "The email provider is limiting requests. Try again later.",
};

export const emailFailureMessage = (code?: string) =>
  code ? providerFailureMessages[code] : undefined;
