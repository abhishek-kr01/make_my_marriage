import "server-only";
import { render } from "@react-email/render";
import { Resend } from "resend";
import { authUnavailable, AuthError } from "@/server/auth/auth-errors";
import { RecoveryEmail } from "./recovery-email";

export async function sendRecoveryEmail({
  apiKey,
  from,
  to,
  link,
  deliveryId,
}: {
  apiKey: string;
  from: string;
  to: string;
  link: string;
  deliveryId: string;
}) {
  const html = await render(RecoveryEmail({ link }));
  const text = `Reset your Make My Marriage password: ${link}\n\nThis link expires 15 minutes after your request. Ignore this email if you didn’t request a password reset.`;
  return new Resend(apiKey).emails.send(
    { from, to, subject: "Reset your Make My Marriage password", html, text },
    {
      idempotencyKey: `password-reset/${deliveryId}`,
      signal: AbortSignal.timeout(5000),
    },
  );
}

export function verifyResendWebhook(payload: string, headers: Headers) {
  const { RESEND_API_KEY, RESEND_WEBHOOK_SECRET } = process.env;
  if (!RESEND_WEBHOOK_SECRET || !RESEND_API_KEY) throw authUnavailable();
  const id = headers.get("svix-id");
  const timestamp = headers.get("svix-timestamp");
  const signature = headers.get("svix-signature");
  if (!id || !timestamp || !signature) {
    throw new AuthError(401, "INVALID_SIGNATURE", "Invalid webhook signature.");
  }
  try {
    const event = new Resend(RESEND_API_KEY).webhooks.verify({
      payload,
      headers: { id, timestamp, signature },
      webhookSecret: RESEND_WEBHOOK_SECRET,
    });
    return { id, event };
  } catch {
    throw new AuthError(401, "INVALID_SIGNATURE", "Invalid webhook signature.");
  }
}
