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

test("guest credentials and organizer membership stay independent for the same email", async ({
  request,
  playwright,
  baseURL,
}) => {
  test.skip(
    process.env.ORGANIZER_E2E !== "1",
    "Requires organizer delivery fixture",
  );
  const origin = baseURL!;
  const other = await playwright.request.newContext({ baseURL: origin });
  const guest = await playwright.request.newContext({ baseURL: origin });
  const member = await playwright.request.newContext({ baseURL: origin });
  const email = randomUUID() + domain;
  const previewPath = api + "/public/organizer-invitations/preview";
  const acceptPath = api + "/organizers/invitations/accept";
  const publicPath = (token: string) => api + "/public/invitations/" + token;
  try {
    const weddingId = await wedding(request, origin);
    await wedding(other, origin);
    const makeGuest = async (owner: APIRequestContext, name: string) =>
      group(owner, origin, [await event(owner, origin, name)], { email });
    const first = await makeGuest(request, "First ceremony");
    const firstLink = await issue(request, origin, first.id);
    const invite = async (owner: APIRequestContext, previous?: string) => {
      const result = await owner.post(
        api + "/organizers/invitations",
        write(origin, { email, role: "MANAGER" }),
      );
      expect(result.status()).toBe(201);
      let link: string | undefined;
      await expect
        .poll(async () => {
          const mail = await request.get(
            mailOrigin + "/inbox?recipient=" + encodeURIComponent(email),
          );
          link = (await mail.json())?.link;
          return Boolean(link && link !== previous);
        })
        .toBe(true);
      const token = new URLSearchParams(new URL(link!).hash.slice(1)).get(
        "token",
      )!;
      return { link: link!, token };
    };
    const invitation = await invite(request);
    expect(
      (
        await guest.post(previewPath, write(origin, { token: firstLink.token }))
      ).status(),
    ).toBe(404);
    expect((await guest.get(publicPath(invitation.token))).status()).toBe(404);

    const firstView = await guest.get(publicPath(firstLink.token));
    expect(firstView.status()).toBe(200);
    const { revision } = (await firstView.json()).data.rsvp;
    expect(
      (
        await guest.put(
          publicPath(firstLink.token) + "/rsvp",
          write(origin, {
            status: "ACCEPTED",
            additionalGuests: 0,
            expectedRevision: revision,
          }),
        )
      ).status(),
    ).toBe(200);
    const joined = await member.post(
      acceptPath,
      write(origin, {
        token: invitation.token,
        name: "Guest and organizer",
        newPassword: "guest organizer test passphrase",
      }),
    );
    expect(joined.status()).toBe(200);
    const membership = (await joined.json()).data.membership;
    expect(membership).toMatchObject({ weddingId, role: "MANAGER" });

    const second = await makeGuest(other, "Second ceremony");
    const secondLink = await issue(other, origin, second.id);
    const otherInvite = await invite(other, invitation.link);
    const conflict = await member.post(
      acceptPath,
      write(origin, { token: otherInvite.token }),
    );
    expect(conflict.status()).toBe(409);
    expect((await conflict.json()).error.code).toBe("ACTIVE_WEDDING_EXISTS");
    expect((await member.get(api + "/dashboard")).status()).toBe(200);
    expect((await member.get(api + "/guests/" + second.id)).status()).toBe(404);

    expect(
      (
        await other.post(
          api + "/guests/" + second.id + "/invitation/revoke",
          write(origin),
        )
      ).status(),
    ).toBe(200);
    expect((await guest.get(publicPath(secondLink.token))).status()).toBe(404);
    expect(
      (
        await guest.post(
          previewPath,
          write(origin, { token: otherInvite.token }),
        )
      ).status(),
    ).toBe(200);
    expect((await member.get(api + "/dashboard")).status()).toBe(200);

    expect(
      (
        await request.delete(
          api + "/organizers/" + membership.id,
          write(origin),
        )
      ).status(),
    ).toBe(204);
    expect((await member.get(api + "/dashboard")).status()).toBe(404);
    const afterRemoval = await guest.get(publicPath(firstLink.token));
    expect(afterRemoval.status()).toBe(200);
    expect((await afterRemoval.json()).data.rsvp.status).toBe("ACCEPTED");
    expect((await guest.get(api + "/dashboard")).status()).toBe(401);
  } finally {
    await Promise.all([other.dispose(), guest.dispose(), member.dispose()]);
  }
});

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
      email: "managed-guest-" + randomUUID() + domain,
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
    const input = {
      type: "GUEST_INVITATION",
      selection: { mode: "SELECTED", guestIds: [row.id] },
    };
    const preview = await manager.post(
      api + "/email-campaigns/preview",
      write(origin, input),
    );
    expect((await preview.json()).data).toMatchObject({ eligible: 1 });
    const outsider = await playwright.request.newContext({ baseURL: origin });
    try {
      await wedding(outsider, origin);
      expect(
        (
          await outsider.post(
            api + "/email-campaigns/preview",
            write(origin, input),
          )
        ).status(),
      ).toBe(404);
      expect(
        (
          await outsider.post(api + "/email-campaigns", {
            headers: { Origin: origin, "Idempotency-Key": randomUUID() },
            data: input,
          })
        ).status(),
      ).toBe(404);
      expect(
        (
          await outsider.get(api + "/guests/" + row.id + "/email-deliveries")
        ).status(),
      ).toBe(404);
    } finally {
      await outsider.dispose();
    }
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
  await page.getByLabel(/Actions for Rao family/).click();
  await page.getByRole("button", { name: "View QR code", exact: true }).click();
  await expect(
    page.getByRole("img", { name: "Personal invitation QR code" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Share via WhatsApp" }),
  ).toHaveAttribute("href", /wa\.me/);
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.setViewportSize({ width: 390, height: 900 });
  const shareDialog = page.getByRole("dialog");
  const copy = shareDialog.getByRole("button", { name: "Copy link" });
  await copy.click();
  await copy.click();
  const copied = shareDialog
    .locator("[data-sonner-toast]")
    .filter({ hasText: "Invitation link copied." });
  await expect(copied).toHaveCount(1);
  await expect(copied).toBeVisible();
  if (process.env.GUEST_VISUAL_DIR)
    await page.screenshot({
      path: process.env.GUEST_VISUAL_DIR + "/guest-share-toast-390.png",
      animations: "disabled",
    });
  await expect
    .poll(
      () =>
        copied.evaluate((element) => {
          const { x, y, width, height } = element.getBoundingClientRect();
          return (
            x >= 0 &&
            x + width <= innerWidth &&
            element.contains(
              document.elementFromPoint(x + width / 2, y + height / 2),
            )
          );
        }),
      { timeout: 2500 },
    )
    .toBe(true);
  const dismiss = copied.getByRole("button", { name: "Dismiss notification" });
  expect(
    await dismiss.evaluate((button) =>
      button instanceof HTMLButtonElement
        ? [button.offsetWidth, button.offsetHeight]
        : [],
    ),
  ).toEqual([44, 44]);
  await page.setViewportSize({ width: 320, height: 900 });
  await page.evaluate(() => {
    document.documentElement.style.fontSize = "200%";
  });
  expect(
    await copied.evaluate((element) => {
      const { left, right } = element.getBoundingClientRect();
      return left >= 0 && right <= innerWidth;
    }),
  ).toBe(true);
  await page.evaluate(() => {
    document.documentElement.style.removeProperty("font-size");
  });
  await page.setViewportSize({ width: 390, height: 900 });
  await dismiss.focus();
  await page.keyboard.press("Enter");
  await expect(copied).toHaveCount(0);
  await page.getByRole("button", { name: "Close dialog" }).click();
  const recipient = await browser.newPage({ baseURL: origin });
  try {
    await recipient.goto(invitation.url);
    await expect(
      recipient.getByRole("heading", { name: "Wedding ceremony", exact: true }),
    ).toBeVisible();
    const fragment = new URL(recipient.url()).hash;
    const skip = recipient.getByRole("link", { name: "Skip to main content" });
    await skip.focus();
    await recipient.keyboard.press("Enter");
    await expect(recipient.getByRole("main")).toBeFocused();
    expect(new URL(recipient.url()).hash).toBe(fragment);
    await recipient.reload();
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
    await expect(
      recipient.getByRole("heading", { name: "RSVP", exact: true }),
    ).toBeFocused();
    await expect(
      recipient
        .locator("[data-sonner-toast]")
        .filter({ hasText: "Your RSVP has been saved." }),
    ).toBeVisible();
    await page.goto("/guests");
    await expect(
      page.getByRole("heading", { name: "Guests", exact: true }),
    ).toBeVisible();
    await page.setViewportSize({ width: 390, height: 900 });
    const filters = page.getByRole("button", { name: "Filters", exact: true });
    await expect(filters).toHaveAttribute("aria-expanded", "false");
    await filters.click();
    await expect(page.getByLabel("Family side")).toBeVisible();
    await filters.click();
    const search = page.getByRole("searchbox", { name: "Search guests" });
    await search.fill("unlikely unmatched fixture search");
    await search.press("Enter");
    await expect(
      page.getByText("No guest groups match these filters."),
    ).toBeVisible();
    await page.getByRole("button", { name: "Clear filters" }).click();
    await expect(search).toBeFocused();
    await expect(search).toHaveValue("");
    await expect(
      page.getByRole("region", { name: "Guest list" }),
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
      await target.setViewportSize({ width: 320, height: 900 });
      expect(
        await target.evaluate(() => {
          document.documentElement.style.fontSize = "200%";
          const width = document.documentElement.scrollWidth;
          document.documentElement.style.removeProperty("font-size");
          return width;
        }),
      ).toBeLessThanOrEqual(320);
    }
  } finally {
    await recipient.close();
  }
});

test("search uses applied filters and clearing resets the draft across tabs", async ({
  page,
  baseURL,
}) => {
  const origin = baseURL!;
  await wedding(page.request, origin);
  await group(page.request, origin, [], {
    name: "Rao family",
    familySide: "PARTNER_ONE",
  });
  await group(page.request, origin, [], {
    name: "Shah family",
    familySide: "PARTNER_TWO",
  });
  await page.goto("/invitations");
  await page.getByRole("button", { name: "Filters", exact: true }).click();
  const side = page.getByLabel("Family side");
  await side.selectOption("PARTNER_ONE");
  await page.getByRole("button", { name: "Filters", exact: true }).click();
  const search = page.getByRole("searchbox", { name: "Search guests" });
  await search.fill("family");
  const results = page.waitForResponse((response) => {
    const url = new URL(response.url());
    return (
      url.pathname === "/api/v1/guests" &&
      url.searchParams.get("q") === "family"
    );
  });
  await search.press("Enter");
  expect(new URL((await results).url()).searchParams.has("familySide")).toBe(
    false,
  );
  await expect(
    page.getByRole("button", { name: "Shah family", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Filters", exact: true }).click();
  await page.getByRole("button", { name: "Apply filters" }).click();
  await expect(
    page.getByRole("button", { name: "Shah family", exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Rao family", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Email campaigns", exact: true })
    .click();
  await page.getByRole("button", { name: "Invitations", exact: true }).click();
  await page.getByRole("button", { name: "Clear filters" }).click();
  await expect(side).toHaveValue("");
  await expect(search).toBeFocused();
  await search.fill("family");
  await search.press("Enter");
  await expect(
    page.getByRole("button", { name: "Shah family", exact: true }),
  ).toBeVisible();
});

test("Enter in Category applies the advanced filter and keeps the search query", async ({
  page,
  baseURL,
}) => {
  await wedding(page.request, baseURL!);
  await group(page.request, baseURL!, [], {
    name: "Rao family",
    category: "Friends",
  });
  await group(page.request, baseURL!, [], {
    name: "Shah family",
    category: "Colleagues",
  });
  await page.goto("/guests");
  await page.getByRole("searchbox", { name: "Search guests" }).fill("family");
  await page.getByRole("button", { name: "Filters", exact: true }).click();
  const category = page.getByLabel("Category", { exact: true });
  await category.fill("Friends");
  const results = page.waitForResponse((response) => {
    const url = new URL(response.url());
    return url.pathname === "/api/v1/guests" && url.searchParams.has("q");
  });
  await category.press("Enter");
  const query = new URL((await results).url()).searchParams;
  expect(query.get("q")).toBe("family");
  expect(query.get("category")).toBe("Friends");
  await expect(page.getByRole("button", { name: "Rao family" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Shah family" })).toHaveCount(
    0,
  );
});

test("Send All confirms draft issuance, then queues each eligible recipient once", async ({
  page,
  baseURL,
}) => {
  test.setTimeout(60_000);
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
  const repeatInput = {
    type: "GUEST_INVITATION",
    selection: { mode: "ALL_ELIGIBLE" },
  };
  const repeatPreview = await request.post(
    api + "/email-campaigns/preview",
    write(origin, repeatInput),
  );
  expect((await repeatPreview.json()).data).toMatchObject({
    eligible: 0,
    reasons: { ALREADY_EMAILED: 2, EMAIL_REQUIRED: 1 },
  });
  expect(
    (
      await request.post(api + "/email-campaigns", {
        headers: { Origin: origin, "Idempotency-Key": randomUUID() },
        data: repeatInput,
      })
    ).status(),
  ).toBe(409);
  expect(await campaigns()).toHaveLength(1);

  const neighbors = await Promise.all(
    ["neighbor-one-", "neighbor-two-"].map(async (prefix) =>
      group(request, origin, [ceremony], {
        email: prefix + randomUUID() + domain,
        category: "Neighbors",
      }),
    ),
  );
  for (const guest of neighbors) await issue(request, origin, guest.id);
  const category = await request.get(api + "/guests?category=Neighbors");
  const ids = ((await category.json()).data as { id: string }[]).map(
    ({ id }) => id,
  );
  expect(new Set(ids)).toEqual(new Set(neighbors.map(({ id }) => id)));
  const selection = {
    type: "GUEST_INVITATION",
    selection: { mode: "SELECTED", guestIds: ids },
  };
  const reviewed = (
    await (
      await request.post(
        api + "/email-campaigns/preview",
        write(origin, selection),
      )
    ).json()
  ).data;
  const { data: editedGuest } = await (
    await request.get(api + "/guests/" + ids[0])
  ).json();
  expect(
    (
      await request.patch(
        api + "/guests/" + ids[0],
        write(origin, {
          expectedRevision: editedGuest.revision,
          email: "changed-" + randomUUID() + domain,
        }),
      )
    ).status(),
  ).toBe(200);
  const stale = await request.post(api + "/email-campaigns", {
    headers: { Origin: origin, "Idempotency-Key": randomUUID() },
    data: {
      ...selection,
      reviewedGuestIds: ids,
      reviewedRecipientHash: reviewed.reviewedRecipientHash,
    },
  });
  expect(stale.status()).toBe(409);
  expect((await stale.json()).error.code).toBe("RECIPIENT_CHANGED");
  const sendSelected = (guestIds: string[]) =>
    request.post(api + "/email-campaigns", {
      headers: { Origin: origin, "Idempotency-Key": randomUUID() },
      data: {
        type: "GUEST_INVITATION",
        selection: { mode: "SELECTED", guestIds },
      },
    });
  const [individual, bulk] = await Promise.all([
    sendSelected([ids[0]]),
    sendSelected(ids),
  ]);
  expect([202, 409]).toContain(individual.status());
  expect(bulk.status()).toBe(202);
  const newCampaigns = (await campaigns()).filter(
    (row: { id: string }) => row.id !== campaign.id,
  );
  expect(
    newCampaigns.reduce(
      (count: number, row: { expectedDeliveryCount: number }) =>
        count + row.expectedDeliveryCount,
      0,
    ),
  ).toBe(2);
});

test("a guest can be added with just a name, emailed from the roster and deliberately resent", async ({
  page,
  baseURL,
}) => {
  const origin = baseURL!;
  const request = page.request;
  const weddingId = await wedding(request, origin);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/guests");
  const dialog = page.getByRole("dialog");
  await page.getByRole("button", { name: "Add guest", exact: true }).click();
  await expect(dialog.getByLabel("Email address")).toBeVisible();
  await expect(dialog.getByLabel("Phone number")).toBeVisible();
  await expect(dialog.getByLabel("Private organizer notes")).toBeHidden();
  await dialog.getByLabel("Guest or group name").fill("Individual guest");
  await dialog.getByRole("button", { name: "Add guest", exact: true }).click();
  await expect(dialog).toBeHidden();
  const guest = (await (await request.get(api + "/guests")).json()).data[0];
  expect(guest).toMatchObject({
    name: "Individual guest",
    invitedEventIds: [],
    invitationState: "DRAFT",
  });
  const rosterRow = () =>
    page.getByRole("listitem").filter({ hasText: "Individual guest" });
  const openEmail = () =>
    rosterRow()
      .getByRole("button", { name: "Send invitation", exact: true })
      .click();
  await openEmail();
  await expect(
    dialog.getByRole("link", { name: "Go to Events" }),
  ).toBeVisible();
  await expect(
    dialog.getByRole("button", { name: "Send invitation", exact: true }),
  ).toHaveCount(0);
  await dialog.getByRole("button", { name: "Close dialog" }).click();
  const privateEvent = await event(
    request,
    origin,
    "Organizer-only planning",
    "ORGANIZERS_ONLY",
  );
  expect(
    (
      await request.patch(
        api + "/guests/" + guest.id,
        write(origin, {
          expectedRevision: guest.revision,
          invitedEventIds: [privateEvent],
        }),
      )
    ).status(),
  ).toBe(200);
  const ceremony = await event(request, origin, "Wedding ceremony");
  const email = "individual-" + randomUUID() + domain;
  const otherEmail = "other-" + randomUUID() + domain;
  const other = await group(request, origin, [ceremony], { email: otherEmail });
  await issue(request, origin, other.id);
  const input = {
    type: "GUEST_INVITATION",
    selection: { mode: "SELECTED", guestIds: [guest.id] },
  };
  const create = (data: unknown, key: string = randomUUID()) =>
    request.post(api + "/email-campaigns", {
      headers: { Origin: origin, "Idempotency-Key": key },
      data,
    });
  const outbox = async () =>
    (
      await (
        await request.get(api + "/guests/" + guest.id + "/email-deliveries")
      ).json()
    ).data;
  const inbox = async (recipient: string) =>
    (
      await request.get(
        mailOrigin + "/inbox?recipient=" + encodeURIComponent(recipient),
      )
    ).json();
  const details = rosterRow().getByRole("button", {
    name: "Individual guest",
    exact: true,
  });
  await page.goto("/invitations");
  await page.getByRole("button", { name: "Send emails" }).click();
  await expect(
    dialog.getByText("Bulk email is unavailable for this wedding.", {
      exact: false,
    }),
  ).toBeVisible();
  await expect(dialog.getByLabel("All eligible groups")).toHaveCount(0);
  await page.goto("/guests");
  await openEmail();
  await dialog.getByLabel("Guest email address").fill(email);
  await dialog.getByLabel("Event to include").selectOption(ceremony);
  await expect(dialog.getByText("RSVP Pending")).toBeVisible();
  const dialogFits = () =>
    dialog.evaluate(
      (element) =>
        element.getBoundingClientRect().right <= window.innerWidth &&
        element.scrollWidth <= element.clientWidth,
    );
  expect(await dialogFits()).toBe(true);
  expect(await outbox()).toHaveLength(0);
  const sendRequest = page.waitForRequest(
    (req) => req.method() === "POST" && req.url().endsWith("/email-campaigns"),
  );
  await dialog
    .getByRole("button", { name: "Send invitation", exact: true })
    .click();
  const send = await sendRequest;
  await expect(page.getByText("Invitation email queued.")).toBeVisible();
  expect(
    (
      await create(send.postDataJSON(), send.headers()["idempotency-key"])
    ).status(),
  ).toBe(202);
  expect((await create(input)).status()).toBe(409);
  await expect.poll(async () => (await outbox())[0]?.status).toBe("ACCEPTED");
  const link = await share(request, origin, guest.id);
  const assigned = (
    await (await request.get(api + "/guests/" + guest.id)).json()
  ).data.invitedEventIds;
  expect(assigned).toEqual([privateEvent, ceremony]);
  const first = await inbox(email);
  expect(first?.link).toBe(link.url);

  await page.setViewportSize({ width: 1440, height: 900 });
  await openEmail();
  await expect(
    dialog.getByText("Latest invitation email · Accepted"),
  ).toBeVisible();
  expect(await dialogFits()).toBe(true);
  const resendRequest = page.waitForRequest(
    (req) => req.method() === "POST" && req.url().endsWith("/email-campaigns"),
  );
  await dialog.getByRole("button", { name: "Resend invitation" }).click();
  const resend = await resendRequest;
  await expect(page.getByText("Invitation resend queued.")).toBeVisible();
  expect((await create(resend.postDataJSON())).status()).toBe(409);
  await expect
    .poll(async () =>
      (await outbox()).map((row: { status: string }) => row.status),
    )
    .toEqual(["ACCEPTED", "ACCEPTED"]);
  const second = await inbox(email);
  expect(second?.link).toBe(link.url);
  expect(second?.id).not.toBe(first?.id);
  expect(await inbox(otherEmail)).toBeNull();
  expect((await share(request, origin, guest.id)).url).toBe(link.url);
  await details.click();
  await expect(dialog.getByText(/Guest invitation · Accepted/)).toHaveCount(2);

  await dbRun(async (db) => {
    const campaigns = db.collection("email_campaigns");
    const seed = await campaigns.findOne({
      weddingId: new mongo.ObjectId(weddingId),
    });
    if (!seed) throw new Error("Expected a completed invitation campaign");
    await campaigns.insertMany(
      Array.from({ length: 8 }, () => ({
        ...seed,
        _id: new mongo.ObjectId(),
        requestKey: randomUUID(),
        status: "COMPLETED",
      })),
    );
  });
  const quota = await create({
    ...input,
    selection: { mode: "SELECTED", guestIds: [other.id] },
  });
  expect(quota.status()).toBe(409);
  expect((await quota.json()).error.code).toBe("EMAIL_LIMIT");
});

test("same-name guests can share contact information and keep independent invitation links", async ({
  page,
  baseURL,
}) => {
  const origin = baseURL!;
  const request = page.request;
  await wedding(request, origin);
  const ceremony = await event(request, origin, "Wedding ceremony");
  const email = "family-" + randomUUID() + domain;
  const original = await group(request, origin, [ceremony], {
    name: "Asha Patel",
    email,
    phone: "+91 (98765) 43210",
    category: "Family",
  });
  await page.goto("/guests");
  const add = page.getByRole("button", { name: "Add guest", exact: true });
  await add.click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Guest or group name").fill("Asha Patel");
  await dialog.getByLabel("Email address").fill(email.toUpperCase());
  await dialog.getByLabel("Phone number").fill("+91 9876543210");
  await dialog.getByText("Additional details", { exact: true }).click();
  await dialog.getByLabel("Category").fill("Friends");
  await dialog.getByLabel(/Wedding ceremony/).check();
  await dialog.getByRole("button", { name: "Add guest", exact: true }).click();
  await expect(dialog.getByText("Matches name, email, phone")).toBeVisible();
  await expect(
    dialog.getByRole("button", { name: "Review existing guest" }),
  ).toBeVisible();
  await dialog.getByRole("button", { name: "Add anyway" }).click();
  await expect(dialog).toBeHidden();
  const sameName = page.getByRole("listitem").filter({
    has: page.getByRole("button", { name: "Asha Patel", exact: true }),
  });
  await expect(sameName).toHaveCount(2);
  await expect(sameName.filter({ hasText: /· Family/ })).toHaveCount(1);
  await expect(sameName.filter({ hasText: /· Friends/ })).toHaveCount(1);
  await sameName
    .filter({ hasText: /· Friends/ })
    .getByRole("button", { name: "Asha Patel", exact: true })
    .click();
  await expect(dialog.getByText(/Friends/)).toBeVisible();
  const rows = (await (await request.get(api + "/guests")).json()).data;
  const added = rows.find((row: { id: string }) => row.id !== original.id);
  expect(added).toMatchObject({
    name: original.name,
    email,
    invitedEventIds: [ceremony],
  });
  const [first, second] = await Promise.all([
    issue(request, origin, original.id),
    issue(request, origin, added.id),
  ]);
  expect(first.url).not.toBe(second.url);
});

test("individual and bulk reminders preview eligibility and prevent overlapping delivery", async ({
  page,
  baseURL,
}) => {
  test.setTimeout(60_000);
  const origin = baseURL!;
  const request = page.request;
  const weddingId = await wedding(request, origin);
  const ceremony = await event(request, origin, "Wedding ceremony");
  const first = await group(request, origin, [ceremony], {
    name: "Pending guest",
    email: "pending-" + randomUUID() + domain,
  });
  const second = await group(request, origin, [ceremony], {
    name: "Other pending guest",
    email: "other-" + randomUUID() + domain,
  });
  const optedOut = await group(request, origin, [ceremony], {
    name: "Opted-out guest",
    email: "opt-out-" + randomUUID() + domain,
  });
  const link = await issue(request, origin, first.id);
  await issue(request, origin, second.id);
  const optOutLink = await issue(request, origin, optedOut.id);
  expect(
    (
      await request.post(
        api + "/public/invitations/" + optOutLink.token + "/opt-out-reminders",
        write(origin),
      )
    ).status(),
  ).toBe(204);
  await dbRun((db) =>
    db
      .collection("weddings")
      .updateOne(
        { _id: new mongo.ObjectId(weddingId) },
        { $set: { "settings.bulkEmailEnabled": true } },
      ),
  );
  await page.goto("/invitations");
  const dialog = page.getByRole("dialog");
  const actions = page.getByLabel(/^Actions for Pending guest,/);
  for (const width of [320, 390, 768, 1024, 1280, 1440, 1920, 2560]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(actions).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await actions.focus();
  await actions.press("Enter");
  await expect(
    page.getByRole("button", { name: "Send RSVP reminder", exact: true }),
  ).toBeVisible();
  await actions.press("Escape");
  await expect(actions).toBeFocused();
  await expect(
    page.getByRole("button", { name: "Send RSVP reminder", exact: true }),
  ).toBeHidden();
  await actions.click();
  await page
    .getByRole("button", { name: "Send RSVP reminder", exact: true })
    .click();
  await dialog.getByRole("button", { name: "Preview recipients" }).click();
  await expect(dialog.getByText(first.email, { exact: true })).toBeVisible();
  await dialog.getByRole("button", { name: "Confirm reminder" }).click();
  await expect(page.getByText("Campaign queued.")).toBeVisible();
  const delivery = async () =>
    (
      await (
        await request.get(api + "/guests/" + first.id + "/email-deliveries")
      ).json()
    ).data;
  await expect.poll(async () => (await delivery())[0]?.status).toBe("ACCEPTED");
  const inbox = await (
    await request.get(
      mailOrigin + "/inbox?recipient=" + encodeURIComponent(first.email),
    )
  ).json();
  expect(inbox.link).toBe(link.url);
  const selected = {
    type: "RSVP_REMINDER",
    selection: { mode: "SELECTED", guestIds: [first.id] },
  };
  const send = (data: unknown) =>
    request.post(api + "/email-campaigns", {
      headers: { Origin: origin, "Idempotency-Key": randomUUID() },
      data,
    });
  expect((await send(selected)).status()).toBe(409);
  await page.getByRole("button", { name: "RSVP responses" }).click();
  await page.getByRole("button", { name: "Send RSVP reminders" }).click();
  await dialog.getByLabel("All eligible groups").check();
  await dialog.getByRole("button", { name: "Preview recipients" }).click();
  await expect(
    dialog.getByText(/3 groups · 1 ready to send · 2 skipped/),
  ).toBeVisible();
  await dialog.getByText("Review recipients", { exact: true }).click();
  await expect(
    dialog.getByText("Opted-out guest", { exact: true }),
  ).toBeVisible();
  await expect(
    dialog.getByText(/reminder was sent in the last 24 hours/i).first(),
  ).toBeVisible();
  await dialog.getByRole("button", { name: "Confirm reminder" }).click();
  await expect(dialog).toBeHidden();
  expect(await delivery()).toHaveLength(1);
  const readSecond = async () =>
    (
      await (
        await request.get(api + "/guests/" + second.id + "/email-deliveries")
      ).json()
    ).data;
  await expect
    .poll(async () => (await readSecond())[0]?.status)
    .toBe("ACCEPTED");
  const [previous] = await delivery();
  await dbRun((db) =>
    db
      .collection("email_deliveries")
      .updateOne(
        { _id: new mongo.ObjectId(previous.id) },
        { $set: { acceptedAt: new Date(Date.now() - 25 * 60 * 60 * 1000) } },
      ),
  );
  const [a, b] = await Promise.all([send(selected), send(selected)]);
  expect([a.status(), b.status()].sort()).toEqual([202, 409]);
});

test("campaign cancellation preserves uncertain outcomes and definite failures can be retried explicitly", async ({
  page,
  baseURL,
}) => {
  const request = page.request;
  const origin = baseURL!;
  await wedding(request, origin);
  const ceremony = await event(request, origin, "Reception");
  const send = async (guestId: string) =>
    request.post(api + "/email-campaigns", {
      headers: { Origin: origin, "Idempotency-Key": randomUUID() },
      data: {
        type: "GUEST_INVITATION",
        selection: { mode: "SELECTED", guestIds: [guestId] },
      },
    });
  const read = async (id: string) =>
    (await (await request.get(api + "/email-campaigns/" + id)).json()).data;
  const uncertain = await group(request, origin, [ceremony], {
    email: "guest-retry-" + randomUUID() + domain,
  });
  await issue(request, origin, uncertain.id);
  const first = (await (await send(uncertain.id)).json()).data;
  await expect
    .poll(() =>
      dbRun((db) =>
        db
          .collection("jobs")
          .findOne({
            campaignId: new mongo.ObjectId(first.id),
            status: "PENDING",
            dispatchState: "ATTEMPTED",
          })
          .then(Boolean),
      ),
    )
    .toBe(true);
  await dbRun((db) =>
    db.collection("jobs").updateOne(
      {
        campaignId: new mongo.ObjectId(first.id),
        status: "PENDING",
        dispatchState: "ATTEMPTED",
      },
      {
        $set: {
          status: "PROCESSING",
          leaseUntil: new Date(Date.now() + 60_000),
        },
      },
    ),
  );
  const cancel = await request.post(
    api + "/email-campaigns/" + first.id + "/cancel",
    write(origin),
  );
  expect(cancel.status()).toBe(200);
  expect((await read(first.id)).counts.UNKNOWN).toBe(1);
  expect((await send(uncertain.id)).status()).toBe(409);

  const rejected = await group(request, origin, [ceremony], {
    email: "guest-permanent-" + randomUUID() + domain,
  });
  const link = await issue(request, origin, rejected.id);
  const another = (await (await send(rejected.id)).json()).data;
  await expect
    .poll(async () => (await read(another.id)).retryableFailedCount)
    .toBe(1);
  await page.goto("/invitations");
  await page.getByRole("button", { name: "Email campaigns" }).click();
  const views = page.getByRole("button", { name: "View campaign" });
  await expect(views).toHaveCount(2);
  await views.first().click();
  const completeFailure = Promise.withResolvers<void>();
  await page.route(
    `**/api/v1/email-campaigns/${another.id}/retry`,
    async (route) => {
      await completeFailure.promise;
      await route.fulfill({
        status: 409,
        json: {
          error: { message: "The selected campaign could not be retried." },
        },
      });
    },
    { times: 1 },
  );
  await page.getByRole("button", { name: "Retry eligible failures" }).click();
  try {
    await expect(views.last()).toBeDisabled();
  } finally {
    completeFailure.resolve();
  }
  const campaignError = page.getByRole("alert").filter({
    hasText: "The selected campaign could not be retried.",
  });
  await expect(campaignError).toBeVisible();
  await views.last().click();
  await expect(campaignError).toHaveCount(0);
  expect(
    (
      await request.post(
        api + "/email-campaigns/" + another.id + "/cancel",
        write(origin),
      )
    ).status(),
  ).toBe(200);
  const retry = await request.post(
    api + "/email-campaigns/" + another.id + "/retry",
    write(origin, {}),
  );
  expect(retry.status()).toBe(202);
  await expect
    .poll(async () => (await read(another.id)).counts.ACCEPTED)
    .toBe(1);
  const delivered = await (
    await request.get(
      mailOrigin + "/inbox?recipient=" + encodeURIComponent(rejected.email),
    )
  ).json();
  expect(delivered.link).toBe(link.url);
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
    reasons: { REMINDERS_OPTED_OUT: 1 },
  });
});
