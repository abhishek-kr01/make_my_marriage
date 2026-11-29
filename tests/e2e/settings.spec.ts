import { randomUUID } from "node:crypto";
import { join } from "node:path";
import {
  expect,
  test,
  type APIRequestContext,
  type Page,
} from "@playwright/test";
import { mongo, Types } from "mongoose";

test.skip(
  process.env.AUTH_E2E !== "1",
  "Requires isolated account and wedding fixtures",
);
const origin = "http://127.0.0.1:3100";
const api = "/api/v1";
const password = "original settings password";
async function checkLayouts(page: Page, name: string) {
  for (const width of [320, 390, 768, 1024, 1280, 1440, 1920, 2560]) {
    await page.setViewportSize({ width, height: 900 });
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
      .toBe(width);
    if (process.env.M6_VISUAL_DIR)
      await page.screenshot({
        path: join(process.env.M6_VISUAL_DIR, name + "-" + width + ".png"),
        fullPage: true,
        animations: "disabled",
      });
  }
  await page.setViewportSize({ width: 390, height: 900 });
  await page.evaluate(() => (document.documentElement.style.fontSize = "200%"));
  await expect
    .poll(async () => {
      return page.evaluate(() => {
        const width = document.documentElement.clientWidth;
        if (document.documentElement.scrollWidth === width)
          return { width, overflow: [] };
        const overflow = [...document.querySelectorAll("main *")]
          .filter(
            (element) => element.getBoundingClientRect().right > width + 1,
          )
          .slice(0, 5)
          .map((element) => [
            element.tagName,
            element.id,
            element.getAttribute("name"),
            element.getBoundingClientRect().right,
          ]);
        return { width: document.documentElement.scrollWidth, overflow };
      });
    })
    .toEqual({ width: 390, overflow: [] });
  await page.evaluate(() => (document.documentElement.style.fontSize = ""));
}
const write = (data?: unknown) => ({
  headers: { Origin: origin },
  ...(data === undefined ? {} : { data }),
});

async function signup(request: APIRequestContext, label: string) {
  const email = randomUUID() + "@example.invalid";
  const res = await request.post(
    api + "/auth/signup",
    write({ name: label, email, password }),
  );
  expect(res.status()).toBe(201);
  return { id: (await res.json()).data.user.id as string, email };
}
async function wedding(request: APIRequestContext) {
  const res = await request.post(
    api + "/weddings",
    write({
      title: "Original Wedding",
      couple: { partnerOneName: "Aarav", partnerTwoName: "Meera" },
      weddingDate: "2027-01-10",
      location: {
        countryCode: "GB",
        city: "London",
        venueName: "Original venue",
      },
    }),
  );
  expect(res.status()).toBe(201);
  return (await res.json()).data.id as string;
}

test("edits saved details without changing the published address or timed events", async ({
  page,
  request,
}) => {
  test.setTimeout(80_000);
  const owner = page.request;
  await signup(owner, "Settings organizer");
  const id = await wedding(owner);
  const website = await owner.post(
    api + "/websites",
    write({ visibility: "PUBLIC" }),
  );
  expect(website.status()).toBe(201);
  const { data: draft } = await website.json();
  const publish = await owner.post(
    api + "/websites/current/publish",
    write({ expectedRevision: draft.revision }),
  );
  expect(publish.status()).toBe(200);

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/settings");
  await page.getByLabel("Wedding title").fill("Updated Wedding");
  await page.getByLabel("Partner one name").fill("Aarav Rao");
  await page.getByLabel("Partner two name").fill("Meera Sen");
  await page.getByLabel("Wedding date").fill("2027-02-12");
  await page.getByLabel("City", { exact: true }).fill("Oxford");
  await page.getByLabel("Wedding time zone").fill("Europe/London");
  await page.getByRole("button", { name: "Save wedding details" }).click();
  await expect(page.getByText("Wedding details saved.")).toBeVisible();
  const details = await owner.get(api + "/weddings/current");
  expect((await details.json()).data).toMatchObject({
    id,
    title: "Updated Wedding",
    couple: { partnerOneName: "Aarav Rao", partnerTwoName: "Meera Sen" },
    weddingDate: "2027-02-12",
    timezone: "Europe/London",
    location: {
      city: "Oxford",
      venueName: "Original venue",
      countryCode: "GB",
    },
  });
  const current = await owner.get(api + "/websites/current");
  expect((await current.json()).data.slug).toBe(draft.slug);
  const publicSite = await request.get("/w/" + draft.slug);
  expect(publicSite.status()).toBe(200);
  expect(await publicSite.text()).toContain("Aarav Rao");

  const event = await owner.post(
    api + "/events",
    write({
      name: "Ceremony",
      status: "SCHEDULED",
      localStartDate: "2027-02-12",
      startsAt: "2027-02-12T13:00:00Z",
    }),
  );
  expect(event.status()).toBe(201);
  const blocked = await owner.patch(
    api + "/weddings/current",
    write({ timezone: "America/New_York" }),
  );
  expect(blocked.status()).toBe(409);
  expect((await blocked.json()).error.code).toBe("TIMEZONE_REVIEW_REQUIRED");
  const printable = await owner.get(
    api + "/reports/event-schedule?from=2027-02-12&to=2027-02-12",
  );
  expect((await printable.json()).data).toMatchObject({
    timezone: "Europe/London",
    events: [{ name: "Ceremony", startsAt: "2027-02-12T13:00:00.000Z" }],
  });
  await page.getByLabel("Default additional guests").fill("2");
  await page.getByLabel("RSVP deadline date").fill("2027-02-11");
  await page.getByLabel("RSVP deadline time").fill("17:00");
  await page.getByRole("button", { name: "Save guest settings" }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Save RSVP deadline" })
    .click();
  await expect(page.getByText("Guest settings saved.")).toBeVisible();
  const guest = await owner.post(
    api + "/guests",
    write({ name: "Invited group" }),
  );
  expect(guest.status()).toBe(201);
  expect((await guest.json()).data.maxAdditionalGuests).toBe(2);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390,
  );
  await checkLayouts(page, "wedding-settings");
  for (const [path, heading] of [
    ["/account", "My profile"],
    ["/reports", "Reports"],
    ["/vendors/discover", "Discover vendors"],
    ["/support", "Help & Support"],
  ]) {
    await page.goto(path);
    await expect(
      page.getByRole("heading", { level: 1, name: heading }),
    ).toBeVisible();
    await checkLayouts(page, path.replace(/^\//, "").replaceAll("/", "-"));
  }
});

test("requires operator reauthentication and restricts settings and reports to the wedding", async ({
  request,
  playwright,
  browser,
}) => {
  const db = new mongo.MongoClient(process.env.MONGODB_URI!);
  const operator = await playwright.request.newContext({ baseURL: origin });
  const manager = await playwright.request.newContext({ baseURL: origin });
  const stranger = await playwright.request.newContext({ baseURL: origin });
  try {
    await signup(request, "Wedding Admin");
    const weddingId = await wedding(request);
    const employee = await signup(operator, "Test Operator");
    const collaborator = await signup(manager, "Wedding Manager");
    await signup(stranger, "Unrelated Organizer");
    await wedding(stranger);
    await db
      .db()
      .collection("users")
      .updateOne(
        { _id: new Types.ObjectId(employee.id) },
        { $set: { platformRole: "OPERATOR" } },
      );
    const now = new Date();
    await db
      .db()
      .collection("wedding_memberships")
      .insertOne({
        weddingId: new Types.ObjectId(weddingId),
        userId: new Types.ObjectId(collaborator.id),
        role: "MANAGER",
        status: "ACTIVE",
        joinedAt: now,
        createdAt: now,
        updatedAt: now,
      });
    expect(
      (
        await manager.patch(
          api + "/weddings/current",
          write({ title: "Edited by Manager" }),
        )
      ).status(),
    ).toBe(200);
    expect(
      (
        await manager.post(api + "/weddings/current/complete", write({}))
      ).status(),
    ).toBe(403);
    expect(
      (
        await request.post(api + "/weddings/current/complete", write({}))
      ).status(),
    ).toBe(200);
    const expense = await request.post(
      api + "/expenses",
      write({
        title: " =1+1",
        amountInPaise: 12345,
        category: "Venue",
        expenseDate: "2027-01-03",
      }),
    );
    expect(expense.status()).toBe(201);
    const report = await manager.get(
      api + "/reports/expenses?from=2027-01-01&to=2027-01-04",
    );
    expect(report.status()).toBe(200);
    expect(await report.text()).toContain("'=1+1");
    expect(
      await (await stranger.get(api + "/reports/expenses")).text(),
    ).not.toContain("12345");
    const ceremony = await request.post(
      api + "/events",
      write({
        name: "Shared ceremony",
        visibility: "INVITED_GUESTS",
        status: "SCHEDULED",
        localStartDate: "2027-01-10",
      }),
    );
    expect(ceremony.status()).toBe(201);
    const { data: event } = await ceremony.json();
    const guest = await request.post(
      api + "/guests",
      write({ name: "Invitation group", invitedEventIds: [event.id] }),
    );
    expect(guest.status()).toBe(201);
    const invitationPath =
      api + "/guests/" + (await guest.json()).data.id + "/invitation";
    expect((await request.post(invitationPath, write())).status()).toBe(201);
    const shared = await request.post(invitationPath + "/share", write());
    expect(shared.status()).toBe(200);
    const token = new URLSearchParams(
      new URL((await shared.json()).data.url).hash.slice(1),
    ).get("token");
    const guestPath = api + "/public/invitations/" + token;
    expect((await stranger.get(guestPath)).status()).toBe(200);
    const abuse = await stranger.post(
      api + "/public/abuse-reports",
      write({
        category: "PRIVACY",
        description: "A fixture privacy report for the operator.",
      }),
    );
    expect(abuse.status()).toBe(202);
    expect((await request.get(api + "/platform/weddings")).status()).toBe(403);
    expect((await operator.get(api + "/platform/weddings")).status()).toBe(403);
    expect(
      (
        await operator.post(
          api + "/platform/session",
          write({ currentPassword: password }),
        )
      ).status(),
    ).toBe(204);
    const consoleContext = await browser.newContext({
      storageState: await operator.storageState(),
    });
    try {
      const consolePage = await consoleContext.newPage();
      await consolePage.goto(origin + "/platform");
      await expect(
        consolePage.getByRole("heading", {
          name: "Platform operations",
          exact: true,
        }),
      ).toBeVisible();
      await checkLayouts(consolePage, "platform");
    } finally {
      await consoleContext.close();
    }
    const workspaces = await operator.get(api + "/platform/weddings");
    expect(workspaces.status()).toBe(200);
    expect(await workspaces.text()).not.toContain("Edited by Manager");
    const reports = await operator.get(
      api + "/platform/abuse-reports?status=OPEN&category=PRIVACY",
    );
    expect(reports.status()).toBe(200);
    const row = (await reports.json()).data.find(
      (data: { description: string }) =>
        data.description === "A fixture privacy report for the operator.",
    );
    expect(row).toBeDefined();
    expect(
      (
        await operator.patch(
          api + "/platform/abuse-reports/" + row.id,
          write({
            status: "RESOLVED",
            resolutionCode: "FIXTURE_REVIEWED",
          }),
        )
      ).status(),
    ).toBe(200);
    expect(
      (
        await operator.post(
          api + "/platform/weddings/" + weddingId + "/suspend",
          write({ currentPassword: password, reasonCode: "TEST_CHECK" }),
        )
      ).status(),
    ).toBe(200);
    expect((await manager.get(api + "/reports/expenses")).status()).toBe(403);
    expect(
      (
        await operator.post(
          api + "/platform/weddings/" + weddingId + "/restore",
          write({ currentPassword: password }),
        )
      ).status(),
    ).toBe(200);
    expect((await manager.get(api + "/reports/expenses")).status()).toBe(200);
    expect((await stranger.get(guestPath)).status()).toBe(404);
    expect(
      (await operator.delete(api + "/platform/session", write())).status(),
    ).toBe(204);
    expect((await operator.get(api + "/platform/weddings")).status()).toBe(403);
  } finally {
    await Promise.all([
      db.close(),
      operator.dispose(),
      manager.dispose(),
      stranger.dispose(),
    ]);
  }
});

test("updates account identity, revokes stale sessions and finishes queued deletions", async ({
  request,
  playwright,
}) => {
  const second = await playwright.request.newContext({ baseURL: origin });
  const db = new mongo.MongoClient(process.env.MONGODB_URI!);
  test.setTimeout(60_000);
  try {
    const owner = await signup(request, "Account owner");
    const weddingId = await wedding(request);
    expect(
      (
        await second.post(
          api + "/auth/login",
          write({ email: owner.email, password }),
        )
      ).status(),
    ).toBe(200);
    const profile = await request.patch(
      api + "/users/me",
      write({ name: "Updated organizer" }),
    );
    expect((await profile.json()).data.name).toBe("Updated organizer");
    expect(
      (
        await request.delete(
          api + "/users/me",
          write({ currentPassword: password, confirmation: "DELETE_ACCOUNT" }),
        )
      ).status(),
    ).toBe(409);
    const next = "a different settings password";
    expect(
      (
        await request.post(
          api + "/auth/change-password",
          write({ currentPassword: password, newPassword: next }),
        )
      ).status(),
    ).toBe(204);
    expect((await second.get(api + "/users/me")).status()).toBe(401);
    expect(
      (
        await request.post(
          api + "/auth/login",
          write({ email: owner.email, password: next }),
        )
      ).status(),
    ).toBe(200);
    expect(
      (
        await request.delete(
          api + "/weddings/current",
          write({ currentPassword: next, confirmation: "DELETE_WEDDING" }),
        )
      ).status(),
    ).toBe(202);
    expect((await request.get(api + "/weddings/current")).status()).toBe(403);
    const jobs = db.db().collection("lifecycle_jobs");
    expect(
      await jobs.countDocuments({
        target: new Types.ObjectId(weddingId),
        kind: "WEDDING",
      }),
    ).toBe(1);
    expect(
      (
        await request.delete(
          api + "/users/me",
          write({ currentPassword: next, confirmation: "DELETE_ACCOUNT" }),
        )
      ).status(),
    ).toBe(202);
    expect((await request.get(api + "/users/me")).status()).toBe(401);
    expect(
      await jobs.countDocuments({
        target: new Types.ObjectId(owner.id),
        kind: "ACCOUNT",
      }),
    ).toBe(1);
    const targets = [
      new Types.ObjectId(owner.id),
      new Types.ObjectId(weddingId),
    ];
    await expect
      .poll(
        async () => {
          await request.get("/api/internal/jobs/process", {
            headers: { Authorization: "Bearer " + process.env.CRON_SECRET },
          });
          return jobs.countDocuments({ target: { $in: targets } });
        },
        { intervals: [200, 400, 600], timeout: 28_000 },
      )
      .toBe(0);
    expect(
      await db.db().collection("users").countDocuments({ _id: targets[0] }),
    ).toBe(0);
    expect(
      await db.db().collection("weddings").countDocuments({ _id: targets[1] }),
    ).toBe(0);
  } finally {
    await Promise.all([second.dispose(), db.close()]);
  }
});
