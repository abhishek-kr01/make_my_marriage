import { createHmac, randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { mongo } from "mongoose";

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
  const privateTitle = "Private wedding before recovery";
  const workspace = await request.post("/api/v1/weddings", {
    headers: { Origin: origin },
    data: {
      title: privateTitle,
      couple: { partnerOneName: "Aarav", partnerTwoName: "Meera" },
    },
  });
  expect(workspace.status()).toBe(201);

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
      "If an account is eligible, we’ll send a password reset link.",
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
  await expect(unknown.json()).resolves.toEqual({ data: { accepted: true } });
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
    page.getByRole("heading", { name: "Password updated" }),
  ).toBeVisible();
  await expect(page).toHaveURL(/\/reset-password$/);
  await page.getByRole("link", { name: "Log in", exact: true }).click();
  await expect(page).toHaveURL(/\/login$/);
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
    page.getByRole("heading", { name: "Workspace access unavailable" }),
  ).toBeVisible();
  await expect(page.getByText(privateTitle)).toHaveCount(0);
  expect((await page.request.get("/api/v1/dashboard")).status()).toBe(403);
  expect(
    (
      await page.request.post("/api/v1/weddings", {
        headers: { Origin: origin },
        data: {
          title: "Replacement",
          couple: { partnerOneName: "A", partnerTwoName: "M" },
        },
      })
    ).status(),
  ).toBe(409);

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

test("reuses a recovery delivery quota reservation across retries", async ({
  baseURL,
  request,
}) => {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error("Set MONGODB_URI to the isolated test database");
  const client = new mongo.MongoClient(uri);
  try {
    const email = `recovery-retry-${randomUUID()}@example.com`;
    const headers = { Origin: baseURL ?? "" };
    const registration = await request.post(`${api}/signup`, {
      headers,
      data: { name: "Retry Organizer", email, password: oldPassword },
    });
    expect(registration.status()).toBe(201);

    const db = client.db();
    const deliveries = db.collection("password_reset_deliveries");
    const quotas = db.collection<{ _id: string; count: number }>("rate_limits");
    const requested = await request.post(`${api}/forgot-password`, {
      headers,
      data: { email },
    });
    expect(requested.status()).toBe(202);
    const firstAttempt = { recipient: email, state: "PENDING", attempts: 1 };
    await expect.poll(() => deliveries.findOne(firstAttempt)).not.toBeNull();
    const pending = await deliveries.findOne(firstAttempt);
    expect(pending?.quotaWindowStart).toBeInstanceOf(Date);
    const key = createHmac("sha256", process.env.AUTH_ACCESS_SECRET ?? "")
      .update(
        JSON.stringify([
          "recovery-email",
          "global",
          pending?.quotaWindowStart.getTime(),
        ]),
      )
      .digest("hex");
    const quota = await quotas.findOne({ _id: key });
    expect(quota?.count).toBeGreaterThan(0);

    await deliveries.updateOne(firstAttempt, {
      $set: { nextAttemptAt: new Date() },
    });
    const processed = await request.get("/api/internal/jobs/process", {
      headers: { Authorization: `Bearer ${process.env.CRON_SECRET}` },
    });
    expect(processed.status()).toBe(200);
    await expect(processed.json()).resolves.toMatchObject({
      data: { completed: 1 },
    });
    await expect(
      deliveries.findOne({ recipient: email }),
    ).resolves.toMatchObject({
      state: "ACCEPTED",
      attempts: 2,
      quotaWindowStart: pending?.quotaWindowStart,
    });
    await expect(quotas.findOne({ _id: key })).resolves.toMatchObject({
      count: quota?.count,
    });
  } finally {
    await client.close();
  }
});
