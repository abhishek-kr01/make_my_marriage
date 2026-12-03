import { createHmac, randomUUID } from "node:crypto";
import {
  expect,
  test,
  type APIRequestContext,
  type Page,
} from "@playwright/test";
import { mongo } from "mongoose";

test.skip(
  process.env.ORGANIZER_E2E !== "1",
  "Requires disposable MongoDB and the local email fixture",
);

const api = "/api/v1/organizers";
const inbox = process.env.RESEND_BASE_URL ?? "http://127.0.0.1:3195";
const oldPassword = "original organizer passphrase";
const freshPassword = "another organizer passphrase";
const emailFor = (prefix = "organizer") =>
  prefix + "-" + randomUUID() + "@example.invalid";
const mutation = (origin: string, data?: unknown) => ({
  headers: { Origin: origin },
  data,
});

async function signup(
  request: APIRequestContext,
  origin: string,
  email = emailFor(),
  name = "Wedding Admin",
) {
  const response = await request.post(
    "/api/v1/auth/signup",
    mutation(origin, { email, name, password: oldPassword }),
  );
  expect(response.status()).toBe(201);
  return (await response.json()).data.user.id as string;
}

async function createWedding(
  request: APIRequestContext,
  origin: string,
  title = "Aarav & Meera",
) {
  const result = await request.post(
    "/api/v1/weddings",
    mutation(origin, {
      title,
      couple: { partnerOneName: "Aarav", partnerTwoName: "Meera" },
    }),
  );
  expect(result.status()).toBe(201);
  return (await result.json()).data.id as string;
}

async function invite(
  request: APIRequestContext,
  origin: string,
  email: string,
  role = "MANAGER",
) {
  const response = await request.post(
    api + "/invitations",
    mutation(origin, { email, role }),
  );
  expect(response.status()).toBe(201);
  return (await response.json()).data.id as string;
}

type Mail = { link: string; id: string };
async function message(
  request: APIRequestContext,
  email: string,
  previous?: string,
): Promise<Mail> {
  let mail: Mail | null = null;
  await expect
    .poll(
      async () => {
        mail = await (
          await request.get(
            inbox + "/inbox?recipient=" + encodeURIComponent(email),
          )
        ).json();
        return Boolean(mail && mail.link !== previous);
      },
      { timeout: 12_000 },
    )
    .toBe(true);
  return mail!;
}

function token(mail: Mail) {
  return new URLSearchParams(new URL(mail.link).hash.slice(1)).get("token")!;
}

function accept(
  request: APIRequestContext,
  origin: string,
  mail: Mail,
  input = {},
) {
  return request.post(
    api + "/invitations/accept",
    mutation(origin, { token: token(mail), ...input }),
  );
}

async function withDatabase<T>(run: (db: mongo.Db) => Promise<T>) {
  const client = new mongo.MongoClient(process.env.MONGODB_URI!);
  try {
    return await run(client.db());
  } finally {
    await client.close();
  }
}

async function checkWidths(page: Page, label: string) {
  for (const width of [320, 390, 768, 1024, 1280, 1440, 1920, 2560]) {
    await page.setViewportSize({ width, height: 900 });
    await page.evaluate(() => document.fonts.ready);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
    const output = process.env.ORGANIZER_VISUAL_DIR;
    if (output && (width === 390 || width === 1440))
      await page.screenshot({
        path: output + "/" + label + "-" + width + ".png",
        fullPage: true,
        animations: "disabled",
      });
  }
}

test("two organizers share the same dashboard and access ends on removal", async ({
  browser,
  page,
  baseURL,
}) => {
  const origin = baseURL!;
  const ownerEmail = emailFor();
  const invitedPassword = "💍".repeat(80);
  await signup(page.request, origin, ownerEmail);
  const weddingId = await createWedding(page.request, origin);
  const email = emailFor();
  await page.goto("/organizers");
  await expect(
    page.getByRole("button", { name: "Leave wedding" }),
  ).toBeDisabled();
  await checkWidths(page, "admin-roster");
  await page.getByRole("button", { name: "Invite organizer" }).click();
  await page.getByLabel("Email address").fill(email);
  await checkWidths(page, "invite-dialog");
  await page.getByRole("button", { name: "Send invitation" }).click();
  const queued = page
    .locator("[data-sonner-toast]")
    .filter({ hasText: "Invitation queued for delivery." });
  await expect(queued).toBeVisible();
  await expect(page.getByText(email)).toBeVisible();
  await checkWidths(page, "invitation-list");
  await page.mouse.move(0, 800);
  await expect(queued).toHaveCount(0, { timeout: 9000 });
  await expect(page.getByText(email)).toBeVisible();

  const recipientContext = await browser.newContext({ baseURL: origin });
  const recipient = await recipientContext.newPage();
  try {
    const mail = await message(page.request, email);
    await recipient.goto(mail.link);
    await expect(
      recipient.getByRole("heading", {
        name: "You’re invited to plan together",
      }),
    ).toBeVisible();
    await checkWidths(recipient, "invitation-landing");
    await expect(recipient.getByLabel("Sample wedding invitation")).toHaveCount(
      0,
    );
    await recipient.getByRole("button", { name: "Create an account" }).click();
    await expect(recipient.getByLabel("Invited email")).toHaveValue(email);
    await expect(recipient.getByLabel("Invited email")).not.toBeEditable();
    await checkWidths(recipient, "invite-create-account");
    await recipient.getByLabel("Full name").fill("Planning Manager");
    await recipient
      .getByLabel("New password", { exact: true })
      .fill(invitedPassword);
    await recipient
      .getByRole("button", { name: "Create account and accept" })
      .click();
    const weddingHeading = recipient.getByRole("heading", {
      name: "Aarav & Meera",
      exact: true,
    });
    await expect(recipient).toHaveURL(/\/dashboard$/);
    await expect(weddingHeading).toBeVisible();
    await recipient.reload();
    await expect(recipient).toHaveURL(/\/dashboard$/);
    await expect(weddingHeading).toBeVisible();
    for (const actor of [page, recipient]) {
      expect(
        (await (await actor.request.get("/api/v1/auth/me")).json()).data
          .membership.weddingId,
      ).toBe(weddingId);
      expect((await actor.request.get("/api/v1/dashboard")).status()).toBe(200);
    }
    await recipient.goto("about:blank");
    await recipientContext.clearCookies({ name: "mmm_access" });
    const refresh = recipient.waitForResponse((response) =>
      response.url().endsWith("/api/v1/auth/refresh"),
    );
    // Restoration owns the follow-up navigation after the initial visit commits.
    await recipient.goto("/dashboard", { waitUntil: "commit" });
    expect((await refresh).status()).toBe(200);
    await expect(recipient).toHaveURL(/\/dashboard$/);
    await expect(weddingHeading).toBeVisible();
    await recipient.goto(mail.link);
    await expect(
      recipient.getByRole("heading", {
        name: "This invitation is unavailable",
      }),
    ).toBeVisible();
    await recipient.getByRole("link", { name: "Open workspace" }).click();
    await expect(recipient).toHaveURL(/\/dashboard$/);
    await expect(weddingHeading).toBeVisible();
    await recipient
      .locator("summary")
      .filter({ hasText: "Organizer account for Planning Manager" })
      .click();
    const logout = recipient.waitForResponse((response) =>
      response.url().endsWith("/api/v1/auth/logout"),
    );
    await recipient.getByRole("button", { name: "Sign out" }).click();
    expect((await logout).status()).toBe(204);
    await expect(recipient).toHaveURL(/\/login$/);
    await recipient.getByLabel("Email").fill(email);
    await recipient
      .getByLabel("Password", { exact: true })
      .fill(invitedPassword);
    await recipient.getByRole("button", { name: "Log in" }).click();
    await expect(recipient).toHaveURL(/\/dashboard$/);
    const memberId = (
      await (await recipient.request.get("/api/v1/auth/me")).json()
    ).data.membership.id;
    expect((await recipient.request.get(api + "/invitations")).status()).toBe(
      403,
    );
    expect(
      (
        await recipient.request.post(
          api + "/invitations",
          mutation(origin, { email: emailFor(), role: "ADMIN" }),
        )
      ).status(),
    ).toBe(403);
    expect(
      (
        await recipient.request.patch(
          api + "/" + memberId,
          mutation(origin, { role: "ADMIN" }),
        )
      ).status(),
    ).toBe(403);
    await recipient.goto("/organizers");
    await expect(
      recipient.getByRole("heading", { name: "Organizers", exact: true }),
    ).toBeVisible();
    await expect(
      recipient.getByRole("button", { name: "Invite organizer" }),
    ).toHaveCount(0);
    await expect(
      recipient.getByRole("button", { name: "Leave wedding" }),
    ).toBeEnabled();
    await checkWidths(recipient, "manager-roster");
    await recipient.getByRole("button", { name: "Leave wedding" }).click();
    await checkWidths(recipient, "leave-dialog");
    await recipient.getByRole("button", { name: "Go back" }).click();

    const activeTask = new mongo.ObjectId();
    const finishedTask = new mongo.ObjectId();
    await withDatabase(async (db) =>
      db.collection("tasks").insertMany(
        [activeTask, finishedTask].map((_id, index) => ({
          _id,
          weddingId: new mongo.ObjectId(weddingId),
          assignedMembershipId: new mongo.ObjectId(memberId),
          status: index === 0 ? "PENDING" : "COMPLETED",
          revision: 1,
        })),
      ),
    );
    await page.reload();
    await page
      .getByRole("button", { name: "Edit relationship for Planning Manager" })
      .click();
    await page.getByLabel(/Relationship label/).fill("Sibling");
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(page.getByText("Sibling")).toBeVisible();
    expect(
      (
        await page.request.patch(
          api + "/" + memberId,
          mutation(origin, { role: "ADMIN" }),
        )
      ).status(),
    ).toBe(200);
    expect((await recipient.request.get(api + "/invitations")).status()).toBe(
      200,
    );
    await recipient.goto("/dashboard");
    await expect(
      recipient
        .locator("summary")
        .filter({ hasText: "Organizer account for Planning Manager" }),
    ).toBeVisible();
    expect(
      (
        await recipient.request.post(
          "/api/v1/auth/login",
          mutation(origin, {
            email: ownerEmail,
            password: oldPassword,
          }),
        )
      ).status(),
    ).toBe(200);
    await recipient.evaluate(() => window.dispatchEvent(new Event("focus")));
    await expect(
      recipient
        .locator("summary")
        .filter({ hasText: "Organizer account for Wedding Admin" }),
    ).toBeVisible();
    expect(
      (
        await recipient.request.post(
          "/api/v1/auth/login",
          mutation(origin, {
            email,
            password: invitedPassword,
          }),
        )
      ).status(),
    ).toBe(200);
    await recipient.evaluate(() => window.dispatchEvent(new Event("focus")));
    await expect(
      recipient
        .locator("summary")
        .filter({ hasText: "Organizer account for Planning Manager" }),
    ).toBeVisible();
    expect(
      (
        await page.request.patch(
          api + "/" + memberId,
          mutation(origin, { role: "MANAGER" }),
        )
      ).status(),
    ).toBe(200);
    expect((await recipient.request.get(api + "/invitations")).status()).toBe(
      403,
    );
    const printedSchedule = await recipientContext.newPage();
    await printedSchedule.goto("/reports/schedule");
    await expect(
      printedSchedule.getByRole("heading", { name: "Event schedule" }),
    ).toBeVisible();
    await page.reload();
    await page.getByRole("button", { name: "Remove Planning Manager" }).click();
    await checkWidths(page, "remove-dialog");
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Remove organizer" })
      .click();
    await expect(
      page.getByText("Organizer removed. Their access has ended."),
    ).toBeVisible();
    const dashboard = await recipient.request.get("/api/v1/dashboard");
    expect(dashboard.status()).toBe(404);
    await printedSchedule.evaluate(() =>
      window.dispatchEvent(new Event("focus")),
    );
    await expect(printedSchedule).toHaveURL(/\/welcome$/);
    await printedSchedule.close();
    // Restoring focus can itself redirect a revoked organizer.
    await recipient.bringToFront();
    await recipient.evaluate(() => window.dispatchEvent(new Event("focus")));
    await expect(recipient).toHaveURL(/\/welcome$/);
    await withDatabase(async (db) => {
      const tasks = db.collection("tasks");
      expect(await tasks.findOne({ _id: activeTask })).not.toHaveProperty(
        "assignedMembershipId",
      );
      expect(await tasks.findOne({ _id: finishedTask })).toHaveProperty(
        "assignedMembershipId",
        new mongo.ObjectId(memberId),
      );
    });
  } finally {
    await recipientContext.close();
  }
});

test("rotation, cancellation, expiry and signed provider events stay separate from membership", async ({
  playwright,
  request,
  baseURL,
}) => {
  const origin = baseURL!;
  await signup(request, origin);
  await createWedding(request, origin);
  const email = emailFor();
  const id = await invite(request, origin, email);
  expect(
    (
      await request.post(
        api + "/invitations",
        mutation(origin, { email, role: "ADMIN" }),
      )
    ).status(),
  ).toBe(409);
  const original = await message(request, email);
  const preview = await request.get(
    "/api/v1/public/organizer-invitations/" + token(original),
  );
  expect(preview.status()).toBe(200);
  expect(preview.headers()["cache-control"]).toContain("no-store");
  expect(Object.keys((await preview.json()).data).sort()).toEqual([
    "expiresAt",
    "recipientEmail",
    "role",
    "weddingTitle",
  ]);

  const outside = await playwright.request.newContext({ baseURL: origin });
  try {
    await signup(outside, origin);
    await createWedding(outside, origin, "Other private wedding");
    for (const suffix of ["/resend", "/cancel"]) {
      expect(
        (
          await outside.post(
            api + "/invitations/" + id + suffix,
            mutation(origin),
          )
        ).status(),
      ).toBe(404);
    }
    expect(
      (
        await accept(outside, origin, original, {
          name: "Wrong Account",
          newPassword: freshPassword,
        })
      ).status(),
    ).toBe(403);
  } finally {
    await outside.dispose();
  }

  expect(
    (
      await request.post(
        api + "/invitations/" + id + "/resend",
        mutation(origin),
      )
    ).status(),
  ).toBe(200);
  const resent = await message(request, email, original.link);
  expect(
    (
      await request.get(
        "/api/v1/public/organizer-invitations/" + token(original),
      )
    ).status(),
  ).toBe(404);
  const event = JSON.stringify({
    type: "email.delivered",
    created_at: new Date().toISOString(),
    data: { email_id: resent.id },
  });
  const eventId = "msg_" + randomUUID();
  const timestamp = String(Math.floor(Date.now() / 1000));
  const signature = createHmac(
    "sha256",
    Buffer.from(process.env.RESEND_WEBHOOK_SECRET!.slice(6), "base64"),
  )
    .update(eventId + "." + timestamp + "." + event)
    .digest("base64");
  const headers = {
    "svix-id": eventId,
    "svix-timestamp": timestamp,
    "svix-signature": "v1," + signature,
  };
  for (let index = 0; index < 2; index++) {
    expect(
      (
        await request.post("/api/v1/webhooks/resend", { headers, data: event })
      ).status(),
    ).toBe(204);
  }
  await expect
    .poll(
      async () =>
        (await (await request.get(api + "/invitations")).json()).data[0],
    )
    .toMatchObject({ status: "PENDING", emailStatus: "DELIVERED" });
  expect(
    (
      await request.post(
        api + "/invitations/" + id + "/cancel",
        mutation(origin),
      )
    ).status(),
  ).toBe(200);
  expect(
    (
      await request.get("/api/v1/public/organizer-invitations/" + token(resent))
    ).status(),
  ).toBe(404);

  const expiringEmail = emailFor();
  const expiringId = await invite(request, origin, expiringEmail);
  const expiring = await message(request, expiringEmail);
  await withDatabase(async (db) =>
    db
      .collection("organizer_invitations")
      .updateOne(
        { _id: new mongo.ObjectId(expiringId) },
        { $set: { expiresAt: new Date(0) } },
      ),
  );
  expect(
    (
      await request.get(
        "/api/v1/public/organizer-invitations/" + token(expiring),
      )
    ).status(),
  ).toBe(404);
  expect(
    (await (await request.get(api + "/invitations?status=EXPIRED")).json())
      .data,
  ).toEqual([expect.objectContaining({ id: expiringId, status: "EXPIRED" })]);
  expect(
    (
      await request.post(
        api + "/invitations/" + expiringId + "/resend",
        mutation(origin),
      )
    ).status(),
  ).toBe(200);
  expect((await message(request, expiringEmail, expiring.link)).link).not.toBe(
    expiring.link,
  );
});

test("claims an unproven account, then uses sign-in to accept as a proven account", async ({
  playwright,
  request,
  page,
  baseURL,
}) => {
  const origin = baseURL!;
  const email = emailFor();
  const old = await playwright.request.newContext({ baseURL: origin });
  const holder = page.request;
  try {
    const userId = await signup(old, origin, email, "Existing Organizer");
    await signup(request, origin);
    await createWedding(request, origin);
    await invite(request, origin, email, "ADMIN");
    const first = await message(request, email);
    expect((await accept(old, origin, first)).status()).toBe(422);
    await page.goto(first.link);
    await page.getByRole("button", { name: "Create an account" }).click();
    await page.getByLabel("Full name").fill("Different name");
    await page.getByLabel("New password", { exact: true }).fill(freshPassword);
    await page
      .getByRole("button", { name: "Create account and accept" })
      .click();
    await expect(
      page.getByRole("heading", { name: "Secure your organizer account" }),
    ).toBeVisible();
    expect((await old.get("/api/v1/auth/me")).status()).toBe(200);
    await checkWidths(page, "invite-secure-account");
    await page.getByLabel("New password", { exact: true }).fill(freshPassword);
    await page.getByRole("button", { name: "Verify email and accept" }).click();
    await expect(page).toHaveURL(/\/dashboard$/);
    await page.reload();
    await expect(page).toHaveURL(/\/dashboard$/);
    const joined = await holder.get("/api/v1/auth/me");
    const joinedAccount = (await joined.json()).data;
    expect(joinedAccount.membership.role).toBe("ADMIN");
    expect(joinedAccount.user).toMatchObject({
      id: userId,
      name: "Existing Organizer",
    });
    expect((await old.get("/api/v1/auth/me")).status()).toBe(401);
    expect((await accept(holder, origin, first)).status()).toBe(404);
    expect(
      (await holder.post("/api/v1/auth/refresh", mutation(origin))).status(),
    ).toBe(200);
    expect(
      (await holder.post("/api/v1/auth/logout", mutation(origin))).status(),
    ).toBe(204);
    await page.goto("/login");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password", { exact: true }).fill(freshPassword);
    await page.getByRole("button", { name: "Log in" }).click();
    await expect(page).toHaveURL(/\/dashboard$/);
    expect((await holder.get(api + "/invitations")).status()).toBe(200);
    await page.goto("/");
    expect(
      (
        await holder.post(
          api + "/leave",
          mutation(origin, { confirmation: "LEAVE_WEDDING" }),
        )
      ).status(),
    ).toBe(204);
    expect((await holder.get("/api/v1/dashboard")).status()).toBe(404);
    await invite(request, origin, email);
    const second = await message(request, email, first.link);
    expect(
      (
        await accept(holder, origin, second, { newPassword: oldPassword })
      ).status(),
    ).toBe(401);
    expect(
      (await holder.post("/api/v1/auth/logout", mutation(origin))).status(),
    ).toBe(204);
    await signup(holder, origin, emailFor(), "Wrong session");
    const staleTab = await page.context().newPage();
    await staleTab.goto("/welcome");
    await page.goto(second.link);
    await expect(
      page.getByText("You’re signed in with a different email.", {
        exact: false,
      }),
    ).toBeVisible();
    await page
      .getByRole("button", { name: "Sign out and switch accounts" })
      .click();
    await expect(staleTab).toHaveURL(/\/login$/);
    await staleTab.close();
    await page
      .getByRole("button", { name: "Sign in to an existing account" })
      .click();
    await checkWidths(page, "invite-sign-in");
    await expect(page.getByLabel("Invited email")).toHaveValue(email);
    await page.getByLabel("Password", { exact: true }).fill(freshPassword);
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(
      page.getByRole("heading", { name: "Confirm your invitation" }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Accept invitation" }).click();
    await expect(page).toHaveURL(/\/dashboard$/);
    expect(
      (
        await holder.post(
          api + "/leave",
          mutation(origin, { confirmation: "LEAVE_WEDDING" }),
        )
      ).status(),
    ).toBe(204);
  } finally {
    await old.dispose();
  }
});

test("claiming an occupied account holds access without transferring it or revealing its wedding", async ({
  playwright,
  page,
  request,
  baseURL,
}) => {
  const origin = baseURL!;
  const email = emailFor();
  const prior = await playwright.request.newContext({ baseURL: origin });
  const holder = await playwright.request.newContext({ baseURL: origin });
  try {
    const userId = await signup(prior, origin, email);
    const occupiedId = await createWedding(
      prior,
      origin,
      "Prior strictly private wedding",
    );
    await signup(request, origin);
    await createWedding(request, origin, "Inviting wedding");
    await invite(request, origin, email);
    const mail = await message(request, email);
    const registration = await accept(holder, origin, mail, {
      name: "Unintended claim",
      newPassword: freshPassword,
    });
    expect(registration.status()).toBe(422);
    expect((await registration.json()).error.code).toBe(
      "INVITATION_CREDENTIALS_REQUIRED",
    );
    expect((await prior.get("/api/v1/dashboard")).status()).toBe(200);
    await page.goto(mail.link);
    await page
      .getByRole("button", { name: "Sign in to an existing account" })
      .click();
    await page
      .getByRole("button", { name: "Verify an unverified account" })
      .click();
    await page.getByLabel("New password", { exact: true }).fill(freshPassword);
    const acceptance = page.waitForResponse((response) =>
      response.url().endsWith(api + "/invitations/accept"),
    );
    await page.getByRole("button", { name: "Verify email and accept" }).click();
    const conflict = await acceptance;
    expect(conflict.status()).toBe(409);
    await expect(
      page.getByRole("link", { name: "Get help with access" }),
    ).toHaveAttribute("href", "/support");
    await expect(
      page.getByRole("link", { name: "Open workspace" }),
    ).toHaveCount(0);
    const payload = await conflict.json();
    expect(payload.error.code).toBe("OWNERSHIP_CONFLICT");
    expect(JSON.stringify(payload)).not.toContain(
      "Prior strictly private wedding",
    );
    expect(JSON.stringify(payload)).not.toContain(occupiedId);
    expect((await prior.get("/api/v1/auth/me")).status()).toBe(401);
    expect(
      (
        await holder.post(
          "/api/v1/auth/login",
          mutation(origin, { email, password: freshPassword }),
        )
      ).status(),
    ).toBe(200);
    expect((await holder.get("/api/v1/dashboard")).status()).toBe(403);
    expect(
      (
        await page.request.post(
          "/api/v1/auth/login",
          mutation(origin, { email, password: freshPassword }),
        )
      ).status(),
    ).toBe(200);
    await page.goto("/dashboard");
    await expect(
      page.getByRole("heading", { name: "Workspace access unavailable" }),
    ).toBeVisible();
    await page.goto("/welcome");
    await expect(
      page.getByRole("heading", { name: "Workspace access unavailable" }),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Contact support" }),
    ).toHaveAttribute("href", "/support");
    await expect(page.getByText("Prior strictly private wedding")).toHaveCount(
      0,
    );
    expect((await accept(holder, origin, mail)).status()).toBe(409);
    await withDatabase(async (db) => {
      const rows = await db
        .collection("wedding_memberships")
        .find({ userId: new mongo.ObjectId(userId) })
        .toArray();
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({
        weddingId: new mongo.ObjectId(occupiedId),
        status: "ACTIVE",
        accessHeldAt: expect.any(Date),
      });
    });
  } finally {
    await prior.dispose();
    await holder.dispose();
  }
});

test("concurrent acceptance and Admin departure retain one membership per account and one Admin", async ({
  playwright,
  request,
  baseURL,
}) => {
  const origin = baseURL!;
  const recipient = await playwright.request.newContext({ baseURL: origin });
  const other = await playwright.request.newContext({ baseURL: origin });
  try {
    await signup(request, origin);
    const weddingId = await createWedding(request, origin);
    await signup(other, origin);
    await createWedding(other, origin, "Competing wedding");
    const email = emailFor();
    await invite(request, origin, email, "ADMIN");
    const first = await message(request, email);
    await invite(other, origin, email, "ADMIN");
    const competing = await message(request, email, first.link);
    const payload = { name: "Second Admin", newPassword: freshPassword };
    const results = await Promise.all([
      accept(recipient, origin, first, payload),
      accept(recipient, origin, first, payload),
      accept(other, origin, competing, payload),
    ]);
    // The competing context is signed in as a different user, so its attempt is blocked.
    expect(results[2].status()).toBe(403);
    expect(
      results
        .slice(0, 2)
        .map((response) => response.status())
        .sort(),
    ).toEqual([200, 404]);
    const memberId = (await (await recipient.get("/api/v1/auth/me")).json())
      .data.membership.id as string;
    expect(
      (
        await other.patch(
          api + "/" + memberId,
          mutation(origin, { role: "MANAGER" }),
        )
      ).status(),
    ).toBe(404);
    expect(
      (await request.delete(api + "/" + memberId, mutation(origin))).status(),
    ).toBe(409);
    const changes = await Promise.all(
      [request, recipient].map((actor) =>
        actor.post(
          api + "/leave",
          mutation(origin, { confirmation: "LEAVE_WEDDING" }),
        ),
      ),
    );
    expect(changes.map((response) => response.status()).sort()).toEqual([
      204, 409,
    ]);
    await withDatabase(async (db) => {
      expect(
        await db.collection("wedding_memberships").countDocuments({
          weddingId: new mongo.ObjectId(weddingId),
          status: "ACTIVE",
          role: "ADMIN",
        }),
      ).toBe(1);
    });
  } finally {
    await recipient.dispose();
    await other.dispose();
  }
});

test("concurrent acceptance of invitations to two weddings binds the account once", async ({
  playwright,
  request,
  baseURL,
}) => {
  const origin = baseURL!;
  const other = await playwright.request.newContext({ baseURL: origin });
  const a = await playwright.request.newContext({ baseURL: origin });
  const b = await playwright.request.newContext({ baseURL: origin });
  try {
    await signup(request, origin);
    await createWedding(request, origin);
    await signup(other, origin);
    await createWedding(other, origin, "Second wedding");
    const email = emailFor();
    await invite(request, origin, email);
    const first = await message(request, email);
    await invite(other, origin, email);
    const second = await message(other, email, first.link);
    const profile = { name: "Shared recipient", newPassword: freshPassword };
    const results = await Promise.all([
      accept(a, origin, first, profile),
      accept(b, origin, second, profile),
    ]);
    expect(
      results.filter((response) => response.status() === 200),
    ).toHaveLength(1);
    expect(
      results.every((response) => [200, 401, 409].includes(response.status())),
    ).toBe(true);
    await withDatabase(async (db) => {
      const account = await db
        .collection("users")
        .findOne({ normalizedEmail: email });
      expect(
        await db
          .collection("wedding_memberships")
          .countDocuments({ userId: account?._id, status: "ACTIVE" }),
      ).toBe(1);
      expect(
        await db
          .collection("organizer_invitations")
          .countDocuments({ recipientEmail: email, status: "ACCEPTED" }),
      ).toBe(1);
    });
  } finally {
    await other.dispose();
    await a.dispose();
    await b.dispose();
  }
});

test("permanent organizer email rejections are actionable and never retried by the worker", async ({
  page,
  baseURL,
}) => {
  const origin = baseURL!;
  const request = page.request;
  await signup(request, origin);
  await createWedding(request, origin);
  const email = emailFor("organizer-permanent");
  await invite(request, origin, email);
  await expect
    .poll(async () => {
      const { data } = await (await request.get(api + "/invitations")).json();
      return data[0]?.emailFailureCode;
    })
    .toBe("PROVIDER_TEST_RECIPIENT_RESTRICTED");
  await page.goto("/organizers");
  await page.getByRole("button", { name: "Pending invitations" }).click();
  await expect(page.getByText(/test sender can only email/)).toBeVisible();
  await expect(page.getByText("private@example.invalid")).toHaveCount(0);
  const delivery = await withDatabase((db) =>
    db
      .collection("email_deliveries")
      .findOne({ recipientEmail: email, purpose: "ORGANIZER_INVITATION" }),
  );
  const job = await withDatabase((db) =>
    db.collection("jobs").findOne({ _id: delivery?.batchJobId }),
  );
  expect(job).toMatchObject({ status: "FAILED", attemptCount: 1 });
});

test("the job processor recovers a transient send failure and fences competing runners", async ({
  request,
  baseURL,
}) => {
  const origin = baseURL!;
  await signup(request, origin);
  await createWedding(request, origin);
  const email = emailFor("organizer-retry");
  const invitationId = await invite(request, origin, email);
  const path = "/api/internal/jobs/process";
  expect((await request.get(path)).status()).toBe(401);
  await withDatabase(async (db) => {
    const delivery = await db
      .collection("email_deliveries")
      .findOne({ organizerInvitationId: new mongo.ObjectId(invitationId) });
    const jobs = db.collection("jobs");
    const filter = { _id: delivery?.batchJobId };
    await expect
      .poll(() => jobs.findOne(filter))
      .toMatchObject({
        status: "PENDING",
        attemptCount: 1,
        quotaReservedAt: expect.any(Date),
      });
    const first = await jobs.findOne(filter);
    expect(
      (await db.collection("email_deliveries").findOne({ _id: delivery?._id }))
        ?.status,
    ).toBe("PENDING");
    const resend = await request.post(
      api + "/invitations/" + invitationId + "/resend",
      mutation(origin),
    );
    expect(resend.status()).toBe(409);
    expect((await resend.json()).error.code).toBe("EMAIL_NEEDS_REVIEW");
    const invitations = db.collection("organizer_invitations");
    const invitationFilter = { _id: new mongo.ObjectId(invitationId) };
    const currentInvite = await invitations.findOne(invitationFilter);
    await invitations.updateOne(invitationFilter, {
      $set: { expiresAt: new Date(0) },
    });
    const fresh = await request.post(
      api + "/invitations",
      mutation(origin, { email, role: "MANAGER" }),
    );
    expect(fresh.status()).toBe(409);
    expect((await fresh.json()).error.code).toBe("EMAIL_NEEDS_REVIEW");
    await invitations.updateOne(invitationFilter, {
      $set: { expiresAt: currentInvite?.expiresAt },
    });
    expect(delivery?.encryptedPayload).toBeTruthy();
    expect(delivery?.encryptedPayload).not.toContain("#token=");
    await jobs.updateOne(filter, { $set: { nextAttemptAt: new Date(0) } });
    const headers = { Authorization: "Bearer " + process.env.CRON_SECRET };
    const responses = await Promise.all([
      request.get(path, { headers }),
      request.get(path, { headers }),
    ]);
    expect(responses.map((response) => response.status())).toEqual([200, 200]);
    await message(request, email);
    expect(await jobs.findOne(filter)).toMatchObject({
      status: "COMPLETED",
      attemptCount: 2,
      providerIdempotencyKey: first?.providerIdempotencyKey,
    });
    const sent = await db
      .collection("email_deliveries")
      .findOne({ _id: delivery?._id });
    expect(sent).toMatchObject({
      status: "ACCEPTED",
      providerEmailId: expect.any(String),
    });
    expect(sent).not.toHaveProperty("encryptedPayload");
  });
});
