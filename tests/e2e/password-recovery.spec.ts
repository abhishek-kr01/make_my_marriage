import { createHmac, randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";

test.skip(
  process.env.AUTH_RECOVERY_E2E !== "1",
  "Requires an isolated MongoDB replica set and email test server",
);

const api = "/api/v1/auth";
const oldPassword = "the organizer’s original passphrase";
const newPassword = "Reset123";
const stubOrigin = process.env.RESEND_BASE_URL ?? "http://127.0.0.1:3195";

test("recovers an organizer account using the emailed link once", async ({
  baseURL,
  page,
  request,
}) => {
  const origin = baseURL ?? "";
  const email = `recovery-${randomUUID()}@example.com`;
  const signup = await request.post(`${api}/signup`, {
    headers: { Origin: origin },
    data: { name: "Recovery Organizer", email, password: oldPassword },
  });
  expect(signup.status()).toBe(201);
  const oldAccess = (await request.storageState()).cookies.find(
    ({ name }) => name === "mmm_access",
  );
  expect(oldAccess).toBeDefined();

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/login");
  await page.getByRole("link", { name: "Forgot password?" }).click();
  await expect(
    page.getByRole("heading", { name: "Forgot your password?" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Send reset link" }).click();
  await expect(
    page.getByText("Enter a valid email address.", { exact: true }),
  ).toBeVisible();
  await page.getByLabel("Email address").fill(email);
  await page.getByRole("button", { name: "Send reset link" }).click();
  await expect(
    page.getByRole("heading", { name: "Check your inbox" }),
  ).toBeVisible();
  await expect(
    page.getByText(
      "If an account exists for that email address, you’ll receive a password reset link shortly.",
    ),
  ).toBeVisible();

  let mail: { link: string; id: string } | null = null;
  const inbox = `${stubOrigin}/inbox?recipient=${encodeURIComponent(email)}`;
  await expect
    .poll(async () => {
      mail = await (await request.get(inbox)).json();
      return Boolean(mail);
    })
    .toBe(true);
  const message = mail as { link: string; id: string } | null;
  if (!message) throw new Error("Recovery email did not arrive");

  const unknownEmail = `unknown-${randomUUID()}@example.com`;
  const unknown = await request.post(`${api}/forgot-password`, {
    headers: { Origin: origin },
    data: { email: unknownEmail },
  });
  expect(unknown.status()).toBe(202);
  await expect(unknown.json()).resolves.toEqual({ accepted: true });
  const unknownInbox = await request.get(
    `${stubOrigin}/inbox?recipient=${encodeURIComponent(unknownEmail)}`,
  );
  await expect(unknownInbox.json()).resolves.toBeNull();

  await page.goto(message.link);
  const password = page.getByLabel("New password");
  await expect(password).toBeVisible();
  await page.reload();
  await expect(password).toBeVisible();
  const token = new URLSearchParams(new URL(message.link).hash.slice(1)).get(
    "token",
  );
  const tooShort = await request.post(`${api}/reset-password`, {
    headers: { Origin: origin },
    data: { token, newPassword: "short77" },
  });
  expect(tooShort.status()).toBe(422);
  await password.fill(newPassword);
  await page.getByRole("button", { name: "Reset password" }).click();
  await expect(
    page.getByText("Password updated. Sign in with your new password."),
  ).toBeVisible();
  const oldSession = await request.get(`${api}/me`, {
    headers: { Cookie: `mmm_access=${oldAccess?.value}` },
  });
  expect(oldSession.status()).toBe(401);
  const oldLogin = await request.post(`${api}/login`, {
    headers: { Origin: origin },
    data: { email, password: oldPassword },
  });
  expect(oldLogin.status()).toBe(401);
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(newPassword);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(
    page.getByRole("heading", { name: "Welcome, Recovery Organizer" }),
  ).toBeVisible();

  await page.goto(message.link);
  await expect(
    page.getByRole("heading", { name: "This reset link is no longer valid" }),
  ).toBeVisible();
  await expect(password).toBeHidden();
  await page.getByRole("link", { name: "Request a new link" }).click();
  await expect(page).toHaveURL(/\/forgot-password$/);

  const id = `msg_${randomUUID()}`;
  const timestamp = String(Math.floor(Date.now() / 1000));
  const body = JSON.stringify({
    type: "email.delivered",
    created_at: new Date().toISOString(),
    data: { email_id: message.id },
  });
  const key = Buffer.from(
    (process.env.RESEND_WEBHOOK_SECRET ?? "").replace(/^whsec_/, ""),
    "base64",
  );
  const signature = createHmac("sha256", key)
    .update(`${id}.${timestamp}.${body}`)
    .digest("base64");
  const webhook = "/api/v1/webhooks/resend";
  const headers = {
    "Content-Type": "application/json",
    "svix-id": id,
    "svix-timestamp": timestamp,
  };
  const invalid = await request.post(webhook, {
    headers: { ...headers, "svix-signature": "v1,invalid" },
    data: body,
  });
  expect(invalid.status()).toBe(401);
  for (let i = 0; i < 2; i++) {
    const signed = await request.post(webhook, {
      headers: { ...headers, "svix-signature": `v1,${signature}` },
      data: body,
    });
    expect(signed.status()).toBe(204);
  }
  expect((await request.get("/api/internal/jobs/process")).status()).toBe(401);
});
