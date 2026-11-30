import { randomUUID } from "node:crypto";
import { expect, test, type APIRequestContext } from "@playwright/test";
import { mongo } from "mongoose";

test.skip(
  process.env.AUTH_E2E !== "1",
  "Requires an isolated MongoDB replica set",
);

async function workspace(
  request: APIRequestContext,
  origin: string,
  name = "Planning test wedding",
) {
  const headers = { Origin: origin };
  const result = await request.post("/api/v1/auth/signup", {
    headers,
    data: {
      name: "Planning organizer",
      email: randomUUID() + "@example.invalid",
      password: "test planning workspace password",
    },
  });
  expect(result.status()).toBe(201);
  const created = await request.post("/api/v1/weddings", {
    headers,
    data: {
      title: name,
      couple: { partnerOneName: "Meera", partnerTwoName: "Aarav" },
    },
  });
  expect(created.status()).toBe(201);
  return (await created.json()).data.id as string;
}

test("planning records enforce boundaries and preserve totals, dates and dependencies", async ({
  request,
  playwright,
  baseURL,
}) => {
  const origin = baseURL!;
  const headers = { Origin: origin };
  const post = (kind: string, data: unknown) =>
    request.post("/api/v1/" + kind, { headers, data });
  const get = (kind: string) => request.get("/api/v1/" + kind);
  const weddingId = await workspace(request, origin);
  const outsider = await playwright.request.newContext({ baseURL: origin });
  const mongoClient = new mongo.MongoClient(process.env.MONGODB_URI!);
  try {
    const foreignWeddingId = await workspace(outsider, origin);
    const options = {
      name: "Haldi celebration",
      status: "SCHEDULED",
      localStartDate: "2027-01-13",
      localEndDate: "2027-01-14",
      startsAt: "2027-01-13T06:00:00+05:30",
      endsAt: "2027-01-14T08:00:00+05:30",
    };
    expect(
      (
        await post("events", { ...options, startsAt: "2027-01-12T00:00:00Z" })
      ).status(),
    ).toBe(422);
    const created = await post("events", options);
    expect(created.status()).toBe(201);
    const event = (await created.json()).data;
    expect(event).toMatchObject({
      revision: 0,
      startsAt: "2027-01-13T00:30:00.000Z",
      visibility: "ORGANIZERS_ONLY",
    });
    expect((await outsider.get("/api/v1/events/" + event.id)).status()).toBe(
      404,
    );
    expect(
      (
        await outsider.post("/api/v1/tasks", {
          headers,
          data: { title: "Foreign event", eventId: event.id },
        })
      ).status(),
    ).toBe(404);

    const taskResult = await post("tasks", {
      title: "Gather flowers",
      dueDate: "2027-01-14",
      eventId: event.id,
    });
    expect(taskResult.status()).toBe(201);
    const task = (await taskResult.json()).data;
    const edits = await Promise.all(
      ["IN_PROGRESS", "COMPLETED"].map((status) =>
        request.patch("/api/v1/tasks/" + task.id, {
          headers,
          data: { status, expectedRevision: 0 },
        }),
      ),
    );
    expect(edits.map((value) => value.status()).sort()).toEqual([200, 409]);

    const template = () =>
      request.post("/api/v1/checklist-templates/wedding-essentials/apply", {
        headers: { ...headers, "Idempotency-Key": randomUUID() },
        data: { itemKeys: ["date", "venue"], eventId: event.id },
      });
    const applied = await Promise.all([template(), template()]);
    expect(applied.map((value) => value.status())).toEqual([200, 200]);
    const counts = await Promise.all(
      applied.map(async (value) => (await value.json()).data.created.length),
    );
    expect(counts.sort()).toEqual([0, 2]);

    const vendorResult = await post("vendors", {
      businessName: "Wedding caterer",
      category: "Catering",
      eventIds: [event.id, event.id],
      agreedCostInPaise: 105000,
    });
    expect(vendorResult.status()).toBe(201);
    const vendor = (await vendorResult.json()).data;
    expect(vendor.eventIds).toEqual([event.id]);
    const receipts = mongoClient.db().collection("media_assets");
    const receiptId = new mongo.ObjectId(),
      foreignReceipt = new mongo.ObjectId();
    await receipts.insertMany(
      (
        [
          [receiptId, weddingId],
          [foreignReceipt, foreignWeddingId],
        ] as const
      ).map(([_id, scope]) => ({
        _id,
        weddingId: new mongo.ObjectId(String(scope)),
        ownerType: "WEDDING",
        status: "AVAILABLE",
        purpose: "RECEIPT",
        variants: { original: { contentType: "image/jpeg" } },
      })),
    );
    const payment = {
      title: "Deposit",
      amountInPaise: 12345,
      category: "Catering",
      expenseDate: "2027-01-14",
      vendorId: vendor.id,
      eventId: event.id,
      paymentMethod: "UPI",
    };
    expect(
      (
        await post("expenses", {
          ...payment,
          receiptAssetId: String(foreignReceipt),
        })
      ).status(),
    ).toBe(404);
    const expense = await post("expenses", {
      ...payment,
      receiptAssetId: String(receiptId),
    });
    expect(expense.status()).toBe(201);
    expect(
      (
        await post("expenses", {
          ...payment,
          receiptAssetId: String(receiptId),
        })
      ).status(),
    ).toBe(409);
    expect(
      (
        await post("expenses", {
          title: "Photographer",
          amountInPaise: 50000,
          category: "Photography",
          expenseDate: "2027-01-14",
          paymentMethod: "CASH",
        })
      ).status(),
    ).toBe(201);
    expect(
      (
        await get(
          "expenses/summary?category=Catering&paymentMethod=UPI&from=2027-01-14&to=2027-01-14",
        )
      ).ok(),
    ).toBe(true);
    const filtered = await get(
      "expenses/summary?category=Catering&paymentMethod=UPI",
    );
    expect((await filtered.json()).data).toMatchObject({
      totalInPaise: 12345,
      byEvent: [
        { eventId: event.id, label: "Haldi celebration", amountInPaise: 12345 },
      ],
    });
    const overview = await get("dashboard");
    expect((await overview.json()).data).toMatchObject({
      events: { total: 1 },
      tasks: { total: 3 },
      expenses: { totalInPaise: 62345 },
      vendors: { total: 1 },
    });
    const agenda = await get("calendar?from=2027-01-14&to=2027-01-14");
    expect((await agenda.json()).data.items).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: event.id, kind: "EVENT" }),
        expect.objectContaining({ id: task.id, kind: "TASK" }),
      ]),
    );
    expect((await get("calendar?from=2027-01-01&to=2027-04-01")).status()).toBe(
      422,
    );

    const dependencies = await get("events/" + event.id + "/dependencies");
    expect((await dependencies.json()).data).toMatchObject({
      tasks: 3,
      expenses: 1,
      vendors: 1,
    });
    expect(
      (
        await request.delete(
          "/api/v1/events/" + event.id + "?expectedRevision=0",
          { headers },
        )
      ).status(),
    ).toBe(409);
    expect(
      (
        await request.delete(
          "/api/v1/events/" + event.id + "?expectedRevision=0&detach=true",
          { headers },
        )
      ).status(),
    ).toBe(204);
    const unlinkedVendor = await get("vendors/" + vendor.id);
    expect((await unlinkedVendor.json()).data).toMatchObject({
      eventIds: [],
      revision: 1,
    });
    expect(
      (
        await request.delete(
          "/api/v1/vendors/" + vendor.id + "?expectedRevision=1",
          { headers },
        )
      ).status(),
    ).toBe(204);
    const list = await get("expenses?q=Deposit");
    expect((await list.json()).data).toEqual([
      expect.objectContaining({
        amountInPaise: 12345,
        eventLabelSnapshot: "Haldi celebration",
        vendorLabelSnapshot: "Wedding caterer",
      }),
    ]);
  } finally {
    await outsider.dispose();
    await mongoClient.close();
  }
});

test("events and planning screens work at compact and desktop widths", async ({
  page,
  baseURL,
}) => {
  test.setTimeout(60_000);
  await workspace(page.request, baseURL!);
  await page.setViewportSize({ width: 390, height: 900 });
  await page.goto("/events");
  await page.getByRole("button", { name: "Add event" }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Mehendi", exact: true })
    .click();
  await page
    .getByRole("dialog")
    .getByRole("combobox", { name: "Status", exact: true })
    .selectOption("SCHEDULED");
  await page
    .getByRole("dialog")
    .getByLabel("Start date", { exact: true })
    .fill("2027-01-12");
  await page
    .getByRole("dialog")
    .getByLabel(/Start time/)
    .fill("18:00");
  await page.getByRole("button", { name: "Save record" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Mehendi", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Mehendi", exact: true }).click();
  await expect(
    page.getByRole("dialog").getByRole("heading", { name: "Mehendi" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Close dialog" }).click();
  await page.goto("/tasks");
  await page.getByRole("button", { name: "Create task" }).first().click();
  await page
    .getByRole("dialog")
    .getByLabel("Task title")
    .fill("Confirm flowers");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Save record" })
    .click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.getByRole("button", { name: "Kanban" }).click();
  const updatePaused = Promise.withResolvers<void>();
  const allowUpdate = Promise.withResolvers<void>();
  await page.route("**/api/v1/tasks/*", async (route) => {
    if (route.request().method() === "PATCH") {
      updatePaused.resolve();
      await allowUpdate.promise;
    }
    await route.continue();
  });
  await page
    .getByRole("combobox", { name: "Change status for Confirm flowers" })
    .selectOption("COMPLETED");
  await updatePaused.promise;
  const progress = page
    .locator("[data-sonner-toast]")
    .filter({ hasText: "Updating task status…" });
  try {
    await expect(progress).toBeVisible();
  } finally {
    allowUpdate.resolve();
  }
  await expect(page.getByText("Task status updated.")).toBeVisible();
  await expect(progress).toHaveCount(0);
  await page.goto("/vendors");
  await page.getByRole("button", { name: "Add vendor" }).first().click();
  await page
    .getByRole("dialog")
    .getByLabel("Business name")
    .fill("Garden Decor");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Save record" })
    .click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.goto("/expenses");
  await page.getByRole("button", { name: "Record expense" }).first().click();
  await page
    .getByRole("dialog")
    .getByLabel("Expense title")
    .fill("Decor advance");
  await page.getByRole("dialog").getByLabel("Amount in rupees").fill("100.45");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Record expense" })
    .click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(
    page.getByRole("region", { name: "Expense totals" }),
  ).toContainText("₹100.45");
  for (const [route, heading] of [
    ["events", "Events"],
    ["tasks", "Tasks & checklists"],
    ["calendar", "Wedding calendar"],
    ["vendors", "My vendors"],
    ["expenses", "Actual expenses"],
  ]) {
    await page.goto("/" + route);
    await expect(
      page.getByRole("heading", { name: heading, exact: true }),
    ).toBeVisible();
    for (const width of [320, 390, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await page.evaluate(() => document.fonts.ready);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(width);
      const dir = process.env.PLANNING_VISUAL_DIR;
      if (dir && (width === 390 || width === 1440))
        await page.screenshot({
          path: dir + "/" + route + "-" + width + ".png",
          fullPage: true,
          animations: "disabled",
        });
    }
  }
});

test("an invited Manager can edit shared planning without organizer-admin privileges", async ({
  request,
  playwright,
  baseURL,
}) => {
  test.skip(
    process.env.ORGANIZER_E2E !== "1",
    "Requires the organizer mail test fixture",
  );
  const origin = baseURL!;
  await workspace(request, origin);
  const headers = { Origin: origin };
  const email = randomUUID() + "@example.invalid";
  const result = await request.post("/api/v1/organizers/invitations", {
    headers,
    data: { email, role: "MANAGER" },
  });
  expect(result.status()).toBe(201);
  const inbox = process.env.RESEND_BASE_URL ?? "http://127.0.0.1:3195";
  let link = "";
  await expect
    .poll(async () => {
      link =
        (
          await (
            await request.get(
              inbox + "/inbox?recipient=" + encodeURIComponent(email),
            )
          ).json()
        )?.link ?? "";
      return link;
    })
    .toContain("#token=");
  const token = new URLSearchParams(new URL(link).hash.slice(1)).get("token");
  const manager = await playwright.request.newContext({ baseURL: origin });
  try {
    expect(
      (
        await manager.post("/api/v1/organizers/invitations/accept", {
          headers,
          data: {
            token,
            name: "Planning manager",
            newPassword: "manager planning password",
          },
        })
      ).status(),
    ).toBe(200);
    const task = await manager.post("/api/v1/tasks", {
      headers,
      data: { title: "Manager task" },
    });
    expect(task.status()).toBe(201);
    const row = (await task.json()).data;
    expect((await request.get("/api/v1/tasks/" + row.id)).status()).toBe(200);
    expect((await manager.get("/api/v1/organizers/invitations")).status()).toBe(
      403,
    );
  } finally {
    await manager.dispose();
  }
});
