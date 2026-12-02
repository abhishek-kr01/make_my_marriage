import { randomUUID } from "node:crypto";
import { expect, test, type APIRequestContext } from "@playwright/test";
import { mongo } from "mongoose";
import {
  displayWeddingDate,
  localCalendarDate,
} from "@/shared/contracts/wedding-date";

test.skip(
  process.env.AUTH_E2E !== "1",
  "Requires an isolated MongoDB replica set",
);

const weddings = "/api/v1/weddings";
const title = "Aarav and Meera’s Wedding";
const couple = { partnerOneName: "Aarav", partnerTwoName: "Meera" };

async function register(
  request: APIRequestContext,
  origin: string,
  name = "Workspace Organizer",
) {
  const email = `wedding-${randomUUID()}@example.invalid`;
  const result = await request.post("/api/v1/auth/signup", {
    headers: { Origin: origin },
    data: { name, email, password: "test organizer passphrase" },
  });
  expect(result.status()).toBe(201);
  const body = await result.json();
  return body.data.user.id as string;
}

test("creates and reopens a real wedding workspace on mobile and desktop", async ({
  page,
  baseURL,
}) => {
  await register(page.request, baseURL!);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/welcome");
  await expect(
    page.getByRole("heading", {
      name: "Something beautiful is about to begin.",
    }),
  ).toBeVisible();
  await page.getByRole("link", { name: "How to join" }).click();
  await expect(
    page.getByRole("heading", { name: "Join an existing wedding" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Back to onboarding" }).click();
  await page.getByRole("link", { name: "Create a wedding" }).click();
  await page.getByRole("button", { name: "Review details" }).click();
  await expect(page.getByText("Enter a wedding title.")).toBeVisible();
  await expect(page.getByLabel("Wedding title")).toBeFocused();

  await page.getByLabel("Wedding title").fill("Draft wedding title");
  await page.getByLabel("Partner 1 name").fill(couple.partnerOneName);
  await page.getByLabel("Partner 2 name").fill(couple.partnerTwoName);
  await page.getByText("Optional wedding details").click();
  await page.getByLabel("City", { exact: true }).fill("Jaipur");
  await page.getByLabel("Estimated guest count").fill("175");
  await page.getByRole("button", { name: "Review details" }).click();
  const reviewHeading = page.getByRole("heading", {
    name: "Review your wedding details",
  });
  await expect(reviewHeading).toBeFocused();
  await expect(
    page.getByText("Draft wedding title", { exact: true }),
  ).toBeVisible();
  expect((await page.request.get(weddings + "/current")).status()).toBe(404);
  await page.getByRole("button", { name: "Edit details" }).click();
  await expect(page.getByLabel("Wedding title")).toBeFocused();
  await expect(page.getByLabel("City", { exact: true })).toHaveValue("Jaipur");
  await expect(page.getByLabel("Estimated guest count")).toHaveValue("175");
  await page.getByLabel("Wedding title").fill(title);
  await page.getByRole("button", { name: "Review details" }).click();
  await expect(reviewHeading).toBeFocused();
  await expect(page.getByText(title, { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Create wedding" }).click();
  await expect(
    page.getByRole("heading", { name: "Your workspace is ready" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Enter your dashboard" }).click();

  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByRole("heading", { name: title })).toBeVisible();
  await expect(page.getByText("Wedding date not set yet")).toBeVisible();
  await expect(
    page.getByRole("group", { name: "Wedding countdown" }),
  ).toHaveCount(0);
  await expect(page.getByText("No upcoming events yet.")).toBeVisible();
  await expect(
    page.getByRole("navigation", { name: "Mobile workspace navigation" }),
  ).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
  const more = page.getByRole("button", { name: "More" });
  await more.press("Enter");
  await expect(
    page.getByRole("link", { name: "Help & Support" }),
  ).toBeVisible();
  const calendar = page.getByRole("link", { name: "Calendar", exact: true });
  await expect(calendar).toBeFocused();
  const [newTab] = await Promise.all([
    page.context().waitForEvent("page"),
    calendar.click({ modifiers: ["ControlOrMeta"] }),
  ]);
  try {
    await expect(newTab).toHaveURL(/\/calendar$/);
    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(more).toHaveAttribute("aria-expanded", "true");
    await expect(calendar).toBeFocused();
  } finally {
    await newTab.close();
  }
  await calendar.click();
  await expect(page).toHaveURL(/\/calendar$/);
  await expect(more).toHaveAttribute("aria-expanded", "false");
  await page.getByRole("link", { name: "Overview", exact: true }).click();

  const mobileNav = page.getByRole("navigation", {
    name: "Mobile workspace navigation",
  });
  const guestsLink = mobileNav.getByRole("link", {
    name: "Guests",
    exact: true,
  });
  await page.setViewportSize({ width: 320, height: 568 });
  await expect(guestsLink).toBeVisible();
  await page.evaluate(() => (document.documentElement.style.fontSize = "200%"));
  await expect(guestsLink).toHaveCount(0);
  await more.press("Enter");
  await expect(guestsLink).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(more).toBeFocused();
  await page.evaluate(() => (document.documentElement.style.fontSize = ""));
  await page.setViewportSize({ width: 390, height: 844 });

  const today = localCalendarDate(new Date(), "Asia/Kolkata");
  const weddingDate = new Date(Date.parse(today) + 2 * 86_400_000)
    .toISOString()
    .slice(0, 10);
  await page.getByText("Set wedding date", { exact: true }).click();
  await page.getByLabel("Wedding date", { exact: true }).fill(weddingDate);
  await page.getByRole("button", { name: "Save wedding date" }).click();
  await expect(
    page
      .getByRole("main")
      .getByText(`${displayWeddingDate(weddingDate)} · Jaipur`, {
        exact: true,
      }),
  ).toBeVisible();
  await expect(
    page.getByRole("group", { name: "Wedding countdown" }),
  ).toContainText("2 days to go");
  const saved = await page.request.get(weddings + "/current");
  await expect(saved.json()).resolves.toMatchObject({
    data: {
      title,
      couple,
      weddingDate,
      timezone: "Asia/Kolkata",
      location: { city: "Jaipur", countryCode: "IN" },
      estimatedGuestCount: 175,
    },
  });

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByRole("button", { name: "Collapse sidebar" }).click();
  await expect(
    page
      .getByRole("navigation", { name: "Workspace navigation", exact: true })
      .getByRole("link", { name: "Discover vendors" }),
  ).toBeVisible();
  const overview = page
    .getByRole("navigation", { name: "Workspace navigation", exact: true })
    .getByRole("link", { name: "Overview" });
  await overview.focus();
  await expect(page.getByRole("tooltip", { includeHidden: true })).toHaveText(
    "Overview",
  );
  await page.getByRole("button", { name: "Expand sidebar" }).click();
  await page.goto("/");
  const dashboardLink = page
    .getByRole("main")
    .getByRole("link", { name: "Go to dashboard" });
  await expect(dashboardLink).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Sign in", exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("link", { name: "Start Planning for Free" }),
  ).toHaveCount(0);
  await page.setViewportSize({ width: 320, height: 844 });
  await page.locator("summary").filter({ hasText: "Menu" }).press("Enter");
  await page
    .getByRole("navigation", { name: "Mobile navigation" })
    .getByRole("link", { name: "Go to dashboard" })
    .click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/create-wedding");
  await expect(
    page.getByRole("heading", { name: "You already belong to a wedding" }),
  ).toBeVisible();
  await page
    .getByRole("link", { name: "Go to your existing workspace" })
    .click();
  await page.goto("/login");
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByRole("heading", { name: title })).toBeVisible();
  await page.context().clearCookies({ name: "mmm_access" });
  await page.goto("/dashboard");
  await expect(page.getByRole("heading", { name: title })).toBeVisible();

  await page.getByText("Change wedding date", { exact: true }).click();
  await page.getByLabel("Wedding date", { exact: true }).fill(today);
  await page.getByRole("button", { name: "Save wedding date" }).click();
  await expect(
    page.getByRole("group", { name: "Wedding countdown" }),
  ).toContainText("Wedding day is here");
  await expect(
    page.getByRole("link", { name: "View upcoming events" }),
  ).toHaveText("View");
  await page
    .getByRole("navigation", { name: "Planning shortcuts" })
    .getByRole("link", { name: "Open calendar" })
    .click();
  await expect(page).toHaveURL(/\/calendar$/);
});

test("serializes creation and keeps reads, writes and aggregates within the current wedding", async ({
  request,
  playwright,
  baseURL,
}) => {
  const headers = { Origin: baseURL! };
  expect((await request.get("/api/v1/dashboard")).status()).toBe(401);
  const userId = await register(request, baseURL!);
  expect((await request.get(weddings + "/current")).status()).toBe(404);
  expect(
    (
      await request.post(weddings, {
        headers: { Origin: "https://example.invalid" },
        data: { title, couple },
      })
    ).status(),
  ).toBe(403);
  for (const invalid of [
    { title, couple, role: "ADMIN" },
    { title, couple, weddingDate: "2027-02-30" },
    { title, couple, timezone: "+05:30" },
    { title, couple, location: { latitude: 25 } },
    { title, couple, estimatedGuestCount: -1 },
  ])
    expect(
      (await request.post(weddings, { headers, data: invalid })).status(),
    ).toBe(422);

  const attempts = await Promise.all([
    request.post(weddings, { headers, data: { title, couple } }),
    request.post(weddings, { headers, data: { title: "Duplicate", couple } }),
  ]);
  expect(attempts.map((entry) => entry.status()).sort()).toEqual([201, 409]);
  const [{ data: first }, conflict] = await Promise.all([
    attempts.find((entry) => entry.status() === 201)!.json(),
    attempts.find((entry) => entry.status() === 409)!.json(),
  ]);
  expect(conflict).toMatchObject({ error: { code: "ACTIVE_WEDDING_EXISTS" } });
  const me = await request.get("/api/v1/auth/me");
  await expect(me.json()).resolves.toMatchObject({
    data: { membership: { weddingId: first.id, role: "ADMIN" } },
  });

  const other = await playwright.request.newContext({ baseURL });
  const client = new mongo.MongoClient(process.env.MONGODB_URI!);
  try {
    await register(other, baseURL!, "Other Organizer");
    const otherCreated = await other.post(weddings, {
      headers,
      data: { title: "Other wedding", couple },
    });
    expect(otherCreated.status()).toBe(201);
    const { data: second } = await otherCreated.json();
    const db = client.db();
    const own = new mongo.ObjectId(first.id);
    const foreign = new mongo.ObjectId(second.id);
    expect(
      await db
        .collection("weddings")
        .countDocuments({ createdByUserId: new mongo.ObjectId(userId) }),
    ).toBe(1);
    expect(
      await db.collection("wedding_memberships").countDocuments({
        userId: new mongo.ObjectId(userId),
        status: "ACTIVE",
      }),
    ).toBe(1);

    await db.collection("expenses").insertMany([
      {
        weddingId: own,
        title: "Own venue",
        amountInPaise: 60000,
        expenseDate: "2026-11-28",
      },
      {
        weddingId: foreign,
        title: "Private foreign venue",
        amountInPaise: 90000,
        expenseDate: "2026-11-28",
      },
    ]);
    const current = await request.get(
      weddings + "/current?weddingId=" + second.id,
    );
    expect(current.headers()["cache-control"]).toBe("private, no-store");
    const currentBody = await current.json();
    expect(currentBody.data.id).toBe(first.id);
    expect(currentBody.data).not.toHaveProperty("membershipVersion");
    const dashboard = await request.get(
      "/api/v1/dashboard?weddingId=" + second.id,
    );
    const body = await dashboard.json();
    expect(body.data).toMatchObject({
      wedding: { id: first.id },
      expenses: { totalInPaise: 60000 },
      guests: { responseRate: null },
      tasks: { completionPercent: null },
      recentExpenses: [{ name: "Own venue", amountInPaise: 60000 }],
    });
    expect(body.data.recentExpenses).toHaveLength(1);
    expect(
      (
        await request.patch(weddings + "/current", {
          headers,
          data: { weddingDate: "2027-01-20", weddingId: second.id },
        })
      ).status(),
    ).toBe(422);

    await db
      .collection("weddings")
      .updateOne({ _id: own }, { $set: { lifecycle: "SUSPENDED" } });
    expect((await request.get("/api/v1/dashboard")).status()).toBe(403);
    expect(
      (
        await request.patch(weddings + "/current", {
          headers,
          data: { weddingDate: null },
        })
      ).status(),
    ).toBe(403);
    expect(
      (
        await request.post(weddings, { headers, data: { title, couple } })
      ).status(),
    ).toBe(409);
    const suspendedAccount = await request.get("/api/v1/auth/me");
    await expect(suspendedAccount.json()).resolves.toMatchObject({
      data: { membership: null },
    });
  } finally {
    await client.close();
    await other.dispose();
  }
});
