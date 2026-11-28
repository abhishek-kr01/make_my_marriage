import { createHmac, randomUUID } from "node:crypto";
import { expect, test, type APIRequestContext } from "@playwright/test";
import { mongo } from "mongoose";
test.skip(
  process.env.GUEST_E2E !== "1",
  "Requires isolated guest credentials and email fixture",
);
const api = "/api/v1";
const domain = "@example.invalid";
const write = (origin: string, data?: unknown) => ({
  headers: { Origin: origin },
  data,
});
const mailOrigin = process.env.RESEND_BASE_URL ?? "http://127.0.0.1:3195";
async function wedding(request: APIRequestContext, origin: string) {
  expect(
    (
      await request.post(
        api + "/auth/signup",
        write(origin, {
          name: "Wedding organizer",
          email: randomUUID() + domain,
          password: "guest verification organizer passphrase",
        }),
      )
    ).status(),
  ).toBe(201);
  const created = await request.post(
    api + "/weddings",
    write(origin, {
      title: "Aarav & Meera’s wedding",
      couple: { partnerOneName: "Aarav", partnerTwoName: "Meera" },
    }),
  );
  expect(created.status()).toBe(201);
  return (await created.json()).data.id as string;
}
async function event(
  request: APIRequestContext,
  origin: string,
  name: string,
  visibility = "INVITED_GUESTS",
) {
  const result = await request.post(
    api + "/events",
    write(origin, {
      name,
      visibility,
      status: "SCHEDULED",
      localStartDate: "2027-04-15",
    }),
  );
  expect(result.status()).toBe(201);
  return (await result.json()).data.id as string;
}
async function group(
  request: APIRequestContext,
  origin: string,
  eventIds: string[],
  data = {},
) {
  const result = await request.post(
    api + "/guests",
    write(origin, {
      name: "Guest family",
      invitedEventIds: eventIds,
      maxAdditionalGuests: 2,
      ...data,
    }),
  );
  expect(result.status()).toBe(201);
  return (await result.json()).data;
}
async function issue(request: APIRequestContext, origin: string, id: string) {
  expect(
    (
      await request.post(api + "/guests/" + id + "/invitation", write(origin))
    ).status(),
  ).toBe(201);
  return share(request, origin, id);
}
async function share(request: APIRequestContext, origin: string, id: string) {
  const result = await request.post(
    api + "/guests/" + id + "/invitation/share",
    write(origin),
  );
  expect(result.status()).toBe(200);
  const url = (await result.json()).data.url as string;
  const token = new URLSearchParams(new URL(url).hash.slice(1)).get("token")!;
  expect(token).toHaveLength(43);
  return { url, token };
}
async function dbRun<T>(action: (db: mongo.Db) => Promise<T>) {
  const client = new mongo.MongoClient(process.env.MONGODB_URI!);
  try {
    return await action(client.db());
  } finally {
    await client.close();
  }
}

test("guest links show only eligible assigned events and preserve attendance through concurrent RSVP, rotation and revocation", async ({
  request,
  playwright,
  baseURL,
}) => {
  const origin = baseURL!;
  const weddingId = await wedding(request, origin);
  const outsider = await playwright.request.newContext({ baseURL: origin });
  const guest = await playwright.request.newContext({ baseURL: origin });
  try {
    expect((await guest.get(api + "/guests")).status()).toBe(401);
    expect((await guest.get(api + "/reports/confirmed-guests")).status()).toBe(
      401,
    );
    await wedding(outsider, origin);
    const visible = await event(request, origin, "Haldi ceremony");
    const visibleSecond = await event(request, origin, "Mehendi ceremony");
    const unrelated = await event(
      request,
      origin,
      "Private unassigned guest event",
    );
    const privateEvent = await event(
      request,
      origin,
      "Internal planning only",
      "ORGANIZERS_ONLY",
    );
    const foreign = await event(outsider, origin, "Other wedding’s event");
    expect(
      (
        await request.post(
          api + "/guests",
          write(origin, {
            name: "Cross-tenant group",
            invitedEventIds: [foreign],
          }),
        )
      ).status(),
    ).toBe(404);
    const row = await group(
      request,
      origin,
      [visible, privateEvent, visibleSecond],
      {
        name: "Kapoor family",
        email: "kapoor" + domain,
        phone: "+91 1234567890",
        notes: "Private contact note",
        invitationMessage: "We are looking forward to celebrating together.",
      },
    );
    expect((await outsider.get(api + "/guests/" + row.id)).status()).toBe(404);
    expect(
      (
        await outsider.post(
          api + "/invitations/issue-batch",
          write(origin, { guestIds: [row.id] }),
        )
      ).status(),
    ).toBe(404);
    const privateOnly = await group(request, origin, [privateEvent]);
    expect(
      (
        await request.post(
          api + "/guests/" + privateOnly.id + "/invitation",
          write(origin),
        )
      ).status(),
    ).toBe(422);
    const issued = await issue(request, origin, row.id);
    const publicPath = api + "/public/invitations/" + issued.token;
    const view = await guest.get(publicPath);
    expect(view.status()).toBe(200);
    expect(view.headers()["cache-control"]).toContain("no-store");
    const preview = (await view.json()).data;
    expect(preview.events.map((item: { id: string }) => item.id)).toEqual(
      expect.arrayContaining([visible, visibleSecond]),
    );
    expect(preview.events).toHaveLength(2);
    for (const forbidden of [
      "kapoor" + domain,
      "1234567890",
      "Private contact note",
      unrelated,
      privateEvent,
      foreign,
      "tokenDigest",
      "encryptedToken",
    ])
      expect(JSON.stringify(preview)).not.toContain(forbidden);
    expect(preview.invitationMessage).toBe(
      "We are looking forward to celebrating together.",
    );
    const put = (
      token: string,
      status: string,
      count: number,
      expectedRevision: number,
    ) =>
      guest.put(
        api + "/public/invitations/" + token + "/rsvp",
        write(origin, { status, additionalGuests: count, expectedRevision }),
      );
    expect(
      (await put(issued.token, "ACCEPTED", 3, preview.rsvp.revision)).status(),
    ).toBe(422);
    const outcomes = await Promise.all([
      put(issued.token, "ACCEPTED", 2, preview.rsvp.revision),
      put(issued.token, "DECLINED", 0, preview.rsvp.revision),
    ]);
    expect(outcomes.map((result) => result.status()).sort()).toEqual([
      200, 409,
    ]);
    const newRevision = (await (await guest.get(publicPath)).json()).data.rsvp
      .revision;
    expect((await put(issued.token, "ACCEPTED", 2, newRevision)).status()).toBe(
      200,
    );
    expect(
      (await put(issued.token, "ACCEPTED", 2, preview.rsvp.revision)).status(),
    ).toBe(200);
    const stats = (await (await request.get(api + "/guests/stats")).json())
      .data;
    expect(stats).toMatchObject({
      issued: 1,
      accepted: 1,
      confirmedAttendees: 3,
      responseRate: 100,
    });
    expect(stats.byEvent).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ eventId: visible, confirmedAttendees: 3 }),
        expect.objectContaining({
          eventId: visibleSecond,
          confirmedAttendees: 3,
        }),
      ]),
    );
    const report = await request.get(
      api + "/reports/confirmed-guests?eventId=" + visible,
    );
    expect(report.status()).toBe(200);
    const confirmedCsv = await report.text();
    expect(confirmedCsv).toContain(
      '"ACCEPTED","2","3","Haldi ceremony | Internal planning only | Mehendi ceremony"',
    );
    expect(confirmedCsv).not.toContain("Private unassigned guest event");
    expect(confirmedCsv).not.toContain("Other wedding’s event");
    await dbRun((db) =>
      db
        .collection("weddings")
        .updateOne(
          { _id: new mongo.ObjectId(weddingId) },
          { $set: { "settings.rsvpDeadlineAt": new Date(0) } },
        ),
    );
    const latest = (await (await guest.get(publicPath)).json()).data;
    expect(latest.canRespond).toBe(false);
    expect(
      (await put(issued.token, "DECLINED", 0, latest.rsvp.revision)).status(),
    ).toBe(409);
    const override = await request.put(
      api + "/guests/" + row.id + "/rsvp",
      write(origin, {
        status: "ACCEPTED",
        additionalGuests: 1,
        expectedRevision: latest.rsvp.revision,
      }),
    );
    expect(override.status()).toBe(200);
    expect((await override.json()).data.rsvp.source).toBe("ORGANIZER");
    expect(
      (
        await request.post(
          api + "/guests/" + row.id + "/invitation/rotate",
          write(origin),
        )
      ).status(),
    ).toBe(200);
    const rotated = await share(request, origin, row.id);
    expect(rotated.token).not.toBe(issued.token);
    expect((await guest.get(publicPath)).status()).toBe(404);
    await dbRun((db) =>
      db
        .collection("guest_invitations")
        .updateOne(
          { guestId: new mongo.ObjectId(row.id) },
          { $set: { expiresAt: new Date(0) } },
        ),
    );
    expect(
      (await guest.get(api + "/public/invitations/" + rotated.token)).status(),
    ).toBe(404);
    expect(
      (
        await request.post(
          api + "/guests/" + row.id + "/invitation/rotate",
          write(origin),
        )
      ).status(),
    ).toBe(200);
    const replacement = await share(request, origin, row.id);
    expect(
      (
        await guest.post(
          api +
            "/public/invitations/" +
            replacement.token +
            "/opt-out-reminders",
          write(origin),
        )
      ).status(),
    ).toBe(204);
    expect(
      (
        await request.post(
          api + "/guests/" + row.id + "/invitation/revoke",
          write(origin),
        )
      ).status(),
    ).toBe(200);
    expect(
      (
        await guest.get(api + "/public/invitations/" + replacement.token)
      ).status(),
    ).toBe(404);
    expect(
      (await (await request.get(api + "/dashboard")).json()).data.guests,
    ).toMatchObject({ issued: 0, confirmedAttendees: 0 });
  } finally {
    await outsider.dispose();
    await guest.dispose();
  }
});

test("CSV preview is read-only and commit applies valid rows with partial outcomes", async ({
  request,
  baseURL,
}) => {
  const origin = baseURL!;
  await wedding(request, origin);
  await group(request, origin, [], { email: "existing" + domain });
  const source =
    '\uFEFFname,email,phone,category,familySide,maxAdditionalGuests,notes\r\n"Sharma, family",new@example.invalid,,Family,MUTUAL,2,"First line\nSecond line"\r\nDuplicate,existing@example.invalid,,,,,\r\nInvalid,not-an-email,,,,,\r\n';
  const preview = await request.post(api + "/guests/import/preview", {
    headers: { Origin: origin, "Content-Type": "text/csv" },
    data: source,
  });
  expect(preview.status()).toBe(200);
  const { data } = await preview.json();
  expect(data.validRows).toHaveLength(2);
  expect(data.errors).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ rowNumber: 4, field: "email" }),
    ]),
  );
  expect(data.duplicates).toMatchObject([
    { rowNumber: 3, code: "POSSIBLE_DUPLICATE" },
  ]);
  expect((await (await request.get(api + "/guests")).json()).meta.total).toBe(
    1,
  );
  const committed = await request.post(
    api + "/guests/import",
    write(origin, { rows: data.validRows, allowPossibleDuplicates: false }),
  );
  expect(committed.status()).toBe(201);
  const result = (await committed.json()).data;
  expect(result.created).toMatchObject([
    {
      name: "Sharma, family",
      notes: "First line\nSecond line",
      invitationState: "DRAFT",
    },
  ]);
  expect(result.errors).toMatchObject([
    { rowNumber: 3, code: "POSSIBLE_DUPLICATE" },
  ]);
  await group(request, origin, [], { name: "=SUM(1,2)" });
  const exportResponse = await request.get(api + "/reports/guests");
  expect(exportResponse.headers()["cache-control"]).toBe("private, no-store");
  const csv = await exportResponse.text();
  expect(csv.split("\r\n")[0]).toBe(
    '"name","email","phone","category","familySide","invitationState","rsvpStatus","additionalGuests","confirmedAttendees","invitedEvents"',
  );
  expect(csv).toContain('"\'=SUM(1,2)"');
});

test("a Manager can share only their current wedding’s guest groups", async ({
  request,
  playwright,
  baseURL,
}) => {
  const origin = baseURL!;
  await wedding(request, origin);
  const email = "guest-manager-" + randomUUID() + domain;
  const invitation = await request.post(
    api + "/organizers/invitations",
    write(origin, { email, role: "MANAGER" }),
  );
  expect(invitation.status()).toBe(201);
  const manager = await playwright.request.newContext({ baseURL: origin });
  try {
    let link = "";
    await expect
      .poll(async () => {
        link =
          (
            await (
              await request.get(
                mailOrigin + "/inbox?recipient=" + encodeURIComponent(email),
              )
            ).json()
          )?.link ?? "";
        return link;
      })
      .toContain("#token=");
    const token = new URLSearchParams(new URL(link).hash.slice(1)).get("token");
    expect(
      (
        await manager.post(
          api + "/organizers/invitations/accept",
          write(origin, {
            token,
            name: "Guest manager",
            newPassword: "manager guest verification passphrase",
          }),
        )
      ).status(),
    ).toBe(200);
    const ceremony = await event(request, origin, "Shared ceremony");
    const row = await group(manager, origin, [ceremony], {
      name: "Created by Manager",
    });
    expect((await request.get(api + "/guests/" + row.id)).status()).toBe(200);
    const shareable = await issue(manager, origin, row.id);
    expect(
      (
        await manager.get(api + "/public/invitations/" + shareable.token)
      ).status(),
    ).toBe(200);
    expect((await manager.get(api + "/organizers/invitations")).status()).toBe(
      403,
    );
  } finally {
    await manager.dispose();
  }
});

test("organizer QR sharing and the login-free RSVP render at compact and desktop widths", async ({
  page,
  browser,
  baseURL,
}) => {
  test.setTimeout(60_000);
  const origin = baseURL!;
  await wedding(page.request, origin);
  const ceremony = await event(page.request, origin, "Wedding ceremony");
  const row = await group(page.request, origin, [ceremony], {
    name: "Rao family",
  });
  const invitation = await issue(page.request, origin, row.id);
  await page.goto("/invitations");
  await page.getByRole("button", { name: "Share / QR", exact: true }).click();
  await expect(
    page.getByRole("img", { name: "Personal invitation QR code" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Share via WhatsApp" }),
  ).toHaveAttribute("href", /wa\.me/);
  await page.getByRole("button", { name: "Close dialog" }).click();
  const recipient = await browser.newPage({ baseURL: origin });
  try {
    await recipient.goto(invitation.url);
    await expect(
      recipient.getByRole("heading", { name: "Wedding ceremony", exact: true }),
    ).toBeVisible();
    await recipient
      .getByRole("button", { name: "RSVP for your group", exact: true })
      .click();
    expect(new URL(recipient.url()).hash).toContain("token=");
    await recipient
      .getByRole("combobox", { name: "Additional guests", exact: true })
      .selectOption("2");
    await recipient.getByRole("button", { name: "Confirm RSVP" }).click();
    await expect(recipient.getByText("Accepted · 3 attending")).toBeVisible();
    await page.goto("/guests");
    await expect(
      page.getByRole("heading", { name: "Guests", exact: true }),
    ).toBeVisible();
    for (const [name, target, destination] of [
      ["guests", page, "/guests"],
      ["invitations", page, "/invitations"],
      ["invite", recipient, null],
    ] as const) {
      if (
        destination &&
        !new URL(target.url()).pathname.endsWith(destination)
      ) {
        await target.goto(destination);
        await expect(
          target.getByRole("heading", {
            name: "Invitations & RSVP",
            exact: true,
          }),
        ).toBeVisible();
      }
      for (const width of [320, 390, 768, 1024, 1440]) {
        await target.setViewportSize({ width, height: 900 });
        await target.evaluate(() => document.fonts.ready);
        expect(
          await target.evaluate(() => document.documentElement.scrollWidth),
        ).toBeLessThanOrEqual(width);
        const directory = process.env.GUEST_VISUAL_DIR;
        if (directory && (width === 390 || width === 1440)) {
          await target.evaluate(() => window.scrollTo(0, 0));
          await target.screenshot({
            path: directory + "/" + name + "-" + width + ".png",
            fullPage: true,
            animations: "disabled",
          });
        }
      }
    }
  } finally {
    await recipient.close();
  }
});

test("Send All confirms draft issuance, then queues each eligible recipient once", async ({
  page,
  baseURL,
}) => {
  const origin = baseURL!;
  const request = page.request;
  const weddingId = await wedding(request, origin);
  const ceremony = await event(request, origin, "Sangeet");
  const emails = [
    "first-" + randomUUID() + domain,
    "second-" + randomUUID() + domain,
  ];
  const draft = await group(request, origin, [ceremony], { email: emails[0] });
  const existing = await group(request, origin, [ceremony], {
    email: emails[1],
  });
  const skipped = await group(request, origin, [ceremony]);
  await issue(request, origin, existing.id);
  await dbRun((db) =>
    db
      .collection("weddings")
      .updateOne(
        { _id: new mongo.ObjectId(weddingId) },
        { $set: { "settings.bulkEmailEnabled": true } },
      ),
  );
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/invitations");
  await page.getByRole("button", { name: "Send emails" }).click();
  await page.getByRole("checkbox", { name: "All eligible groups" }).check();
  await page.getByRole("button", { name: "Preview recipients" }).click();
  await expect(
    page.getByText("3 groups · 1 ready to send · 1 skipped"),
  ).toBeVisible();
  const guest = async (id: string) =>
    (await (await request.get(api + "/guests/" + id)).json()).data;
  expect((await guest(draft.id)).invitationState).toBe("DRAFT");
  await expect(
    page.getByRole("button", { name: "Confirm send all" }),
  ).toBeDisabled();
  await page
    .getByRole("button", { name: "Confirm and issue draft links" })
    .click();
  await expect(
    page.getByText("3 groups · 2 ready to send · 1 skipped"),
  ).toBeVisible();
  expect((await guest(draft.id)).invitationState).toBe("ISSUED");
  expect((await guest(skipped.id)).invitationState).toBe("DRAFT");
  const campaigns = async () =>
    (await (await request.get(api + "/email-campaigns")).json()).data;
  expect(await campaigns()).toHaveLength(0);
  await page.getByRole("button", { name: "Confirm send all" }).click();
  await expect(page.getByText("Campaign queued.")).toBeVisible();
  await expect
    .poll(async () => (await campaigns())[0]?.counts.ACCEPTED)
    .toBeGreaterThan(0);
  const worker = await request.get("/api/internal/jobs/process", {
    headers: { Authorization: "Bearer " + process.env.CRON_SECRET },
  });
  expect(worker.status()).toBe(200);
  await expect
    .poll(async () => (await campaigns())[0]?.counts.ACCEPTED)
    .toBe(2);
  const [campaign] = await campaigns();
  const deliveries = (
    await (
      await request.get(api + "/email-campaigns/" + campaign.id + "/deliveries")
    ).json()
  ).data;
  expect(
    deliveries
      .map((row: { recipientEmail: string }) => row.recipientEmail)
      .sort(),
  ).toEqual([...emails].sort());
  const inbox = await Promise.all(
    emails.map(
      async (email) =>
        (await (
          await request.get(
            mailOrigin + "/inbox?recipient=" + encodeURIComponent(email),
          )
        ).json()) as { id: string; link: string },
    ),
  );
  for (const mail of inbox) {
    expect(mail?.link).toMatch(/\/invite#token=[A-Za-z0-9_-]{43}$/);
  }
  expect(new Set(inbox.map((mail) => mail.link)).size).toBe(2);
  expect(new Set(inbox.map((mail) => mail.id)).size).toBe(2);
});

test("campaign retries use a stable send key and reconcile signed delivery events", async ({
  request,
  baseURL,
}) => {
  const origin = baseURL!;
  await wedding(request, origin);
  const ceremony = await event(request, origin, "Reception");
  const email = "guest-retry-" + randomUUID() + domain;
  const row = await group(request, origin, [ceremony], {
    email,
    invitationMessage: "Join us for dinner.",
  });
  await issue(request, origin, row.id);
  const input = {
    type: "GUEST_INVITATION",
    selection: { mode: "SELECTED", guestIds: [row.id] },
  };
  const preview = await request.post(
    api + "/email-campaigns/preview",
    write(origin, input),
  );
  expect((await preview.json()).data).toMatchObject({
    selected: 1,
    eligible: 1,
    bulkAllowed: false,
  });
  const key = randomUUID();
  const create = () =>
    request.post(api + "/email-campaigns", {
      headers: { Origin: origin, "Idempotency-Key": key },
      data: input,
    });
  const result = await create();
  expect(result.status()).toBe(202);
  const campaign = (await result.json()).data;
  await expect
    .poll(() =>
      dbRun((db) =>
        db
          .collection("jobs")
          .findOne({
            campaignId: new mongo.ObjectId(campaign.id),
            status: "PENDING",
            attemptCount: 1,
          })
          .then(Boolean),
      ),
    )
    .toBe(true);
  expect((await (await create()).json()).data.id).toBe(campaign.id);
  const saved = await dbRun((db) =>
    db
      .collection("jobs")
      .findOne({ campaignId: new mongo.ObjectId(campaign.id) }),
  );
  await dbRun((db) =>
    db
      .collection("jobs")
      .updateOne({ _id: saved?._id }, { $set: { nextAttemptAt: new Date(0) } }),
  );
  expect(
    (
      await request.get("/api/internal/jobs/process", {
        headers: { Authorization: "Bearer " + process.env.CRON_SECRET },
      })
    ).status(),
  ).toBe(200);
  let mail: { id: string; link: string } | null = null;
  await expect
    .poll(async () => {
      mail = await (
        await request.get(
          mailOrigin + "/inbox?recipient=" + encodeURIComponent(email),
        )
      ).json();
      return Boolean(mail);
    })
    .toBe(true);
  const job = await dbRun((db) =>
    db.collection("jobs").findOne({ _id: saved?._id }),
  );
  expect(job).toMatchObject({
    providerIdempotencyKey: saved?.providerIdempotencyKey,
    attemptCount: 2,
    status: "COMPLETED",
  });
  const eventBody = JSON.stringify({
    type: "email.delivered",
    created_at: new Date().toISOString(),
    data: { email_id: mail!.id },
  });
  const id = "msg_" + randomUUID(),
    time = String(Math.floor(Date.now() / 1000));
  const secret = Buffer.from(
    process.env.RESEND_WEBHOOK_SECRET!.slice(6),
    "base64",
  );
  const signature = createHmac("sha256", secret)
    .update(id + "." + time + "." + eventBody)
    .digest("base64");
  for (let index = 0; index < 2; index++) {
    expect(
      (
        await request.post(api + "/webhooks/resend", {
          headers: {
            "svix-id": id,
            "svix-timestamp": time,
            "svix-signature": "v1," + signature,
          },
          data: eventBody,
        })
      ).status(),
    ).toBe(204);
  }
  expect(
    (await (await request.get(api + "/email-campaigns/" + campaign.id)).json())
      .data,
  ).toMatchObject({
    status: "COMPLETED",
    counts: { DELIVERED: 1, ACCEPTED: 0 },
  });
  const reminderEmail = "reminder-" + randomUUID() + domain;
  const pendingGroup = await group(request, origin, [ceremony], {
    email: reminderEmail,
  });
  const invitation = await issue(request, origin, pendingGroup.id);
  const reminder = {
    type: "RSVP_REMINDER",
    selection: { mode: "SELECTED", guestIds: [pendingGroup.id] },
  };
  const bulk = await request.post(api + "/email-campaigns", {
    headers: { Origin: origin, "Idempotency-Key": randomUUID() },
    data: {
      ...input,
      selection: { mode: "SELECTED", guestIds: [row.id, pendingGroup.id] },
    },
  });
  expect(bulk.status()).toBe(409);
  const queued = await request.post(api + "/email-campaigns", {
    headers: { Origin: origin, "Idempotency-Key": randomUUID() },
    data: reminder,
  });
  expect(queued.status()).toBe(202);
  await expect
    .poll(async () =>
      Boolean(
        await (
          await request.get(
            mailOrigin +
              "/inbox?recipient=" +
              encodeURIComponent(reminderEmail),
          )
        ).json(),
      ),
    )
    .toBe(true);
  expect(
    (
      await request.post(
        api + "/public/invitations/" + invitation.token + "/opt-out-reminders",
        write(origin),
      )
    ).status(),
  ).toBe(204);
  const optedOut = await request.post(
    api + "/email-campaigns/preview",
    write(origin, reminder),
  );
  expect((await optedOut.json()).data).toMatchObject({
    eligible: 0,
    reasons: { REMINDER_INELIGIBLE: 1 },
  });
});
