import { randomUUID } from "node:crypto";
import { expect, test, type APIRequestContext } from "@playwright/test";
import sharp from "sharp";

test.skip(
  process.env.WEBSITE_E2E !== "1",
  "Requires an isolated website database and private cover fixture",
);
const api = "/api/v1";
const origin = "http://127.0.0.1:3100";
const write = (data?: unknown) => ({ headers: { Origin: origin }, data });

async function wedding(request: APIRequestContext) {
  const signup = await request.post(
    api + "/auth/signup",
    write({
      name: "Wedding organizer",
      email: randomUUID() + "@example.invalid",
      password: "wedding website test passphrase",
    }),
  );
  expect(signup.status()).toBe(201);
  const response = await request.post(
    api + "/weddings",
    write({
      title: "Aarav and Meera’s wedding",
      couple: { partnerOneName: "Aarav", partnerTwoName: "Meera" },
      weddingDate: "2027-04-15",
    }),
  );
  expect(response.status()).toBe(201);
}
async function createEvent(
  request: APIRequestContext,
  name: string,
  visibility: string,
) {
  const response = await request.post(
    api + "/events",
    write({
      name,
      visibility,
      status: "SCHEDULED",
      localStartDate: "2027-04-15",
    }),
  );
  expect(response.status()).toBe(201);
  return (await response.json()).data.id as string;
}
async function invite(request: APIRequestContext, eventId: string) {
  const created = await request.post(
    api + "/guests",
    write({ name: "Private guest name", invitedEventIds: [eventId] }),
  );
  expect(created.status()).toBe(201);
  const id = (await created.json()).data.id as string;
  expect(
    (
      await request.post(api + "/guests/" + id + "/invitation", write())
    ).status(),
  ).toBe(201);
  const shared = await request.post(
    api + "/guests/" + id + "/invitation/share",
    write({ channel: "COPY" }),
  );
  expect(shared.status()).toBe(200);
  const url = (await shared.json()).data.url as string;
  const token = new URLSearchParams(new URL(url).hash.slice(1)).get("token")!;
  expect(token).toMatch(/^[\w-]{43}$/);
  return { id, token, url };
}
async function updated(request: APIRequestContext) {
  return (await (await request.get(api + "/websites/current")).json()).data;
}

test("website slugs are unique, normalized and immutable after publication", async ({
  request,
  playwright,
}) => {
  const other = await playwright.request.newContext({ baseURL: origin });
  try {
    await Promise.all([wedding(request), wedding(other)]);
    const same = await Promise.all([
      request.post(api + "/websites", write({})),
      request.post(api + "/websites", write({})),
      other.post(api + "/websites", write({})),
    ]);
    expect(same.map((response) => response.status()).sort()).toEqual([
      201, 201, 409,
    ]);
    const site = await updated(request);
    const foreign = await updated(other);
    expect([site.slug, foreign.slug].sort()).toEqual([
      "aarav-meera-2027-04-15",
      "aarav-meera-2027-04-15-2",
    ]);
    expect(site.visibility).toBe("INVITATION_ONLY");
    expect(
      (
        await request.patch(
          api + "/websites/current",
          write({ slug: foreign.slug, expectedRevision: site.revision }),
        )
      ).status(),
    ).toBe(409);
    expect(
      (
        await request.patch(
          api + "/websites/current",
          write({ slug: "admin", expectedRevision: site.revision }),
        )
      ).status(),
    ).toBe(422);
    const changes = await Promise.all(
      ["FLORAL_ROMANCE", "MODERN_MINIMAL"].map((theme) =>
        request.patch(
          api + "/websites/current",
          write({
            theme,
            expectedRevision: site.revision,
            customization: { welcomeMessage: "Saved once." },
          }),
        ),
      ),
    );
    expect(changes.map((response) => response.status()).sort()).toEqual([
      200, 409,
    ]);
    const draft = await updated(request);
    const published = await request.post(
      api + "/websites/current/publish",
      write({ expectedRevision: draft.revision }),
    );
    expect(published.status()).toBe(200);
    const first = (await published.json()).data;
    const withdrawn = await request.post(
      api + "/websites/current/unpublish",
      write({ expectedRevision: first.revision }),
    );
    const unpublished = (await withdrawn.json()).data;
    expect(unpublished).toMatchObject({
      status: "UNPUBLISHED",
      slug: site.slug,
      publishedAt: first.publishedAt,
      customization: { welcomeMessage: "Saved once." },
    });
    expect(
      (
        await request.patch(
          api + "/websites/current",
          write({
            slug: "different-address",
            expectedRevision: unpublished.revision,
          }),
        )
      ).status(),
    ).toBe(409);
  } finally {
    await other.dispose();
  }
});

test("public and invitation websites enforce event, livestream and cover visibility", async ({
  request,
  browser,
  playwright,
}) => {
  const guest = await playwright.request.newContext({ baseURL: origin });
  const outsider = await playwright.request.newContext({ baseURL: origin });
  const guestPage = await browser.newPage({ baseURL: origin });
  try {
    await wedding(request);
    await wedding(outsider);
    const publicEvent = await createEvent(
      request,
      "Public reception",
      "PUBLISHED_WEBSITE",
    );
    const assigned = await createEvent(
      request,
      "Private Haldi",
      "INVITED_GUESTS",
    );
    const unassigned = await createEvent(
      request,
      "Unassigned event",
      "INVITED_GUESTS",
    );
    const internal = await createEvent(
      request,
      "Internal planning",
      "ORGANIZERS_ONLY",
    );
    const credential = await invite(request, assigned);
    const hidden = await invite(request, unassigned);
    const stream = (
      eventId: string,
      title: string,
      visibility?: string,
      youtubeUrl = "https://www.youtube.com/live/abcdefghijk",
    ) =>
      request.post(
        api + "/livestreams",
        write({ eventId, title, visibility, youtubeUrl, enabled: true }),
      );
    expect(
      (await stream(internal, "Hidden stream", "PUBLISHED_WEBSITE")).status(),
    ).toBe(422);
    expect(
      (
        await stream(
          assigned,
          "Invalid URL",
          undefined,
          "https://www.youtube.com.fake.test/watch?v=abcdefghijk",
        )
      ).status(),
    ).toBe(422);
    expect(
      (
        await stream(publicEvent, "Public event private stream", undefined)
      ).status(),
    ).toBe(201);
    expect(
      (await stream(publicEvent, "Duplicate stream", undefined)).status(),
    ).toBe(409);
    const privateStream = await stream(assigned, "Invited Haldi stream");
    expect(privateStream.status()).toBe(201);
    const streamDto = (await privateStream.json()).data;
    expect((await guest.get(api + "/livestreams")).status()).toBe(401);
    expect(
      (await outsider.get(api + "/livestreams/" + streamDto.id)).status(),
    ).toBe(404);
    const guestView = async (token: string) =>
      guest.post(api + "/public/invitations/preview", write({ token }));
    const standalone = (await (await guestView(credential.token)).json()).data;
    expect(standalone.website).toBeUndefined();
    expect(
      standalone.livestreams.map(({ title }: { title: string }) => title),
    ).toEqual(["Invited Haldi stream"]);
    const created = await request.post(
      api + "/websites",
      write({
        slug: "website-visibility",
        theme: "FLORAL_ROMANCE",
        customization: {
          welcomeMessage: "A private welcome",
          publicContact: { email: "contact@example.invalid" },
        },
      }),
    );
    expect(created.status()).toBe(201);
    const draft = (await created.json()).data;
    const publicPath = api + "/public/websites/" + draft.slug;
    expect((await guest.get(publicPath)).status()).toBe(404);
    expect((await guest.get(api + "/websites/current/preview")).status()).toBe(
      401,
    );
    const cover = await sharp({
      create: { width: 16, height: 16, channels: 3, background: "#803f56" },
    })
      .png()
      .toBuffer();
    const upload = (data: Buffer) =>
      request.post(
        api + "/websites/current/cover?expectedRevision=" + draft.revision,
        {
          headers: { Origin: origin, "Content-Type": "image/png" },
          data,
        },
      );
    expect((await upload(Buffer.from("this is not an image"))).status()).toBe(
      422,
    );
    const uploaded = await upload(cover);
    expect(uploaded.status()).toBe(200);
    expect((await guest.get(api + "/websites/current/cover")).status()).toBe(
      401,
    );
    const preview = (
      await (await request.get(api + "/websites/current/preview")).json()
    ).data;
    const organizerImage = await request.get(preview.heroUrl);
    expect(organizerImage.headers()).toMatchObject({
      "content-type": "image/webp",
      "cache-control": "private, no-store",
    });
    expect((await sharp(await organizerImage.body()).metadata()).format).toBe(
      "webp",
    );
    expect(preview.contact).toBeUndefined();
    const ready = (await uploaded.json()).data;
    const published = await request.post(
      api + "/websites/current/publish",
      write({ expectedRevision: ready.revision }),
    );
    expect(published.status()).toBe(200);
    expect((await guest.get(publicPath)).status()).toBe(404);
    expect((await guest.get(publicPath + "/cover")).status()).toBe(404);
    const scoped = (
      await (
        await guest.get(
          api + "/public/invitations/" + credential.token + "/website",
        )
      ).json()
    ).data;
    expect(scoped.events.map(({ name }: { name: string }) => name)).toEqual([
      "Private Haldi",
    ]);
    expect(scoped).toMatchObject({
      rsvpAvailable: true,
      heroUrl: api + "/public/invitations/website/cover",
    });
    expect(JSON.stringify(scoped)).not.toContain("Private guest name");
    expect(JSON.stringify(scoped)).not.toContain(credential.token);
    const another = (
      await (
        await guest.get(
          api + "/public/invitations/" + hidden.token + "/website",
        )
      ).json()
    ).data;
    expect(another.events.map(({ name }: { name: string }) => name)).toEqual([
      "Unassigned event",
    ]);
    expect(another.livestreams).toEqual([]);
    await guestPage.setViewportSize({ width: 1920, height: 1080 });
    await guestPage.goto(credential.url);
    const invitation = guestPage.getByRole("main");
    const livestreams = guestPage.getByRole("region", {
      name: "Livestream and recordings",
    });
    await expect(invitation).toBeVisible();
    await expect(livestreams).toBeVisible();
    const invitationBounds = await invitation.boundingBox();
    const livestreamBounds = await livestreams.boundingBox();
    expect(livestreamBounds?.x).toBe(invitationBounds?.x);
    expect(livestreamBounds?.width).toBe(invitationBounds?.width);

    await guestPage.setViewportSize({ width: 390, height: 844 });
    await guestPage
      .getByRole("button", { name: "View wedding website" })
      .click();
    await expect(
      guestPage.getByRole("heading", { name: "Aarav & Meera" }),
    ).toBeVisible();
    await expect(
      guestPage.getByRole("img", { name: "Wedding cover" }),
    ).toBeVisible();
    await expect(
      guestPage.getByRole("link", { name: "Watch on YouTube" }),
    ).toHaveAttribute("href", "https://www.youtube.com/watch?v=abcdefghijk");
    await guestPage.route("https://www.youtube-nocookie.com/**", (route) =>
      route.fulfill({ body: "local player boundary" }),
    );
    await guestPage
      .getByRole("button", { name: "Load YouTube player" })
      .click();
    await expect(guestPage.locator("iframe")).toHaveAttribute(
      "src",
      "https://www.youtube-nocookie.com/embed/abcdefghijk",
    );
    const { website } = (await (await guestView(credential.token)).json()).data;
    await guestPage.goto(website.url + new URL(credential.url).hash);
    await expect(
      guestPage.getByRole("heading", { name: "Aarav & Meera" }),
    ).toBeVisible();
    const amended = await request.patch(
      api + "/websites/current",
      write({
        expectedRevision: (await updated(request)).revision,
        visibility: "PUBLIC",
        customization: { sections: { contact: true } },
      }),
    );
    expect(amended.status()).toBe(200);
    const publicSite = (await (await guest.get(publicPath)).json()).data;
    const weddingPage = await guest.get(`/w/${draft.slug}`, {
      headers: { "User-Agent": "LinkedInBot/1.0" },
    });
    expect(weddingPage.ok()).toBe(true);
    const [weddingHead] = (await weddingPage.text()).split("</head>");
    expect(weddingHead).toContain('name="robots" content="noindex, nofollow');
    expect(weddingHead).not.toMatch(
      /rel="canonical"|property="og:|name="twitter:|website-visibility|A private welcome|contact@example\.invalid/,
    );
    expect(publicSite.events.map(({ name }: { name: string }) => name)).toEqual(
      ["Public reception"],
    );
    expect(publicSite).toMatchObject({
      livestreams: [],
      contact: { email: "contact@example.invalid" },
      rsvpAvailable: false,
    });
    expect((await guest.get(publicPath + "/cover")).status()).toBe(200);
    const publicWithInvite = (
      await (
        await guest.get(
          api + "/public/invitations/" + credential.token + "/website",
        )
      ).json()
    ).data;
    expect(
      publicWithInvite.livestreams.map(({ title }: { title: string }) => title),
    ).toEqual(["Invited Haldi stream"]);
    const publicStream = (
      await (
        await request.get(api + "/livestreams?eventId=" + publicEvent)
      ).json()
    ).data[0];
    const promote = await request.patch(
      api + "/livestreams/" + publicStream.id,
      write({
        visibility: "PUBLISHED_WEBSITE",
        expectedRevision: publicStream.revision,
      }),
    );
    expect(promote.status()).toBe(200);
    const publicWithStream = (await (await guest.get(publicPath)).json()).data;
    expect(
      publicWithStream.livestreams.map(({ title }: { title: string }) => title),
    ).toEqual(["Public event private stream"]);
    const event = (
      await (await request.get(api + "/events/" + publicEvent)).json()
    ).data;
    const removeEvent =
      api + "/events/" + publicEvent + "?expectedRevision=" + event.revision;
    expect((await request.delete(removeEvent, write())).status()).toBe(409);
    expect(
      (await request.delete(removeEvent + "&detach=true", write())).status(),
    ).toBe(204);
    expect(
      (await request.get(api + "/livestreams/" + publicStream.id)).status(),
    ).toBe(404);
    const replay = await request.patch(
      api + "/livestreams/" + streamDto.id,
      write({
        expectedRevision: streamDto.revision,
        mode: "RECORDING",
        youtubeUrl: "https://youtu.be/0123456789a",
        enabled: false,
      }),
    );
    expect((await replay.json()).data).toMatchObject({
      mode: "RECORDING",
      enabled: false,
      youtubeVideoId: "0123456789a",
    });
    expect(
      (await (await guestView(credential.token)).json()).data.livestreams,
    ).toEqual([]);
    expect(
      (
        await request.post(
          api + "/guests/" + credential.id + "/invitation/revoke",
          write(),
        )
      ).status(),
    ).toBe(200);
    expect(
      (
        await guest.get(
          api + "/public/invitations/" + credential.token + "/website",
        )
      ).status(),
    ).toBe(404);
    expect(
      (
        await guest.post(
          api + "/public/invitations/website/cover",
          write({ token: credential.token }),
        )
      ).status(),
    ).toBe(404);
    const current = await updated(request);
    expect(
      (
        await request.post(
          api + "/websites/current/unpublish",
          write({ expectedRevision: current.revision }),
        )
      ).status(),
    ).toBe(200);
    expect((await guest.get(publicPath)).status()).toBe(404);
    expect((await guest.get(publicPath + "/cover")).status()).toBe(404);
  } finally {
    await guestPage.close();
    await guest.dispose();
    await outsider.dispose();
  }
});

test("a Manager can update the shared site and loses access on removal", async ({
  request,
  playwright,
}) => {
  test.skip(
    process.env.ORGANIZER_E2E !== "1",
    "Requires the local organizer email fixture",
  );
  const manager = await playwright.request.newContext({ baseURL: origin });
  try {
    await wedding(request);
    const email = randomUUID() + "@example.invalid";
    const invite = await request.post(
      api + "/organizers/invitations",
      write({ email, role: "MANAGER" }),
    );
    expect(invite.status()).toBe(201);
    const inbox = process.env.RESEND_BASE_URL ?? "http://127.0.0.1:3195";
    let link = "";
    await expect
      .poll(async () => {
        const delivery = await request.get(
          inbox + "/inbox?recipient=" + encodeURIComponent(email),
        );
        link = (await delivery.json())?.link ?? "";
        return link;
      })
      .toContain("#token=");
    const token = new URLSearchParams(new URL(link).hash.slice(1)).get("token");
    expect(
      (
        await manager.post(
          api + "/organizers/invitations/accept",
          write({
            token,
            name: "Website manager",
            newPassword: "website manager passphrase",
          }),
        )
      ).status(),
    ).toBe(200);
    const website = await manager.post(
      api + "/websites",
      write({ theme: "MODERN_MINIMAL" }),
    );
    expect(website.status()).toBe(201);
    const site = (await website.json()).data;
    expect((await updated(request)).id).toBe(site.id);
    const { membership } = (await (await manager.get(api + "/auth/me")).json())
      .data;
    expect(membership.role).toBe("MANAGER");
    expect(
      (
        await request.delete(api + "/organizers/" + membership.id, write())
      ).status(),
    ).toBe(204);
    expect((await manager.get(api + "/websites/current")).status()).toBe(404);
    expect(
      (
        await manager.post(
          api + "/websites/current/publish",
          write({ expectedRevision: site.revision }),
        )
      ).status(),
    ).toBe(404);
  } finally {
    await manager.dispose();
  }
});

test("organizer editor, theme samples, publication and stream editing fit responsive widths", async ({
  page,
  browser,
}) => {
  test.setTimeout(60_000);
  await wedding(page.request);
  await createEvent(page.request, "Wedding ceremony", "PUBLISHED_WEBSITE");
  await page.goto("/website");
  await page.getByRole("button", { name: "Choose a theme" }).click();
  await expect(
    page.getByRole("heading", { name: "Royal Elegance" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Soft Romance" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Modern Minimal" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Create website draft" }).click();
  await page.getByLabel("Welcome message").fill("Celebrate together.");
  await page
    .getByLabel("Couple introduction")
    .fill("Our families brought us together.");
  await page
    .getByRole("combobox", { name: "Theme", exact: true })
    .selectOption("MODERN_MINIMAL");
  await page.getByLabel("Who can view the website").selectOption("PUBLIC");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Website changes saved.")).toBeVisible();
  const visitor = await browser.newPage({ baseURL: origin });
  try {
    for (const width of [320, 390, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await expect(
        page.getByRole("heading", { name: "Website appearance" }),
      ).toBeVisible();
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(width);
      await visitor.setViewportSize({ width, height: 900 });
      for (const theme of [
        "royal-traditional",
        "floral-romance",
        "modern-minimal",
      ]) {
        await visitor.goto("/website-themes/" + theme);
        await expect(
          visitor.getByRole("heading", { level: 1, name: "Aarav & Meera" }),
        ).toBeVisible();
        expect(
          await visitor.evaluate(() => document.documentElement.scrollWidth),
        ).toBeLessThanOrEqual(width);
      }
    }
    await page.getByRole("button", { name: "Review and publish" }).click();
    const current = await updated(page.request);
    expect(
      (
        await page.request.patch(
          api + "/websites/current",
          write({
            slug: "reviewed-" + randomUUID().slice(0, 8),
            expectedRevision: current.revision,
          }),
        )
      ).status(),
    ).toBe(200);
    const publishDialog = page.getByRole("dialog");
    await publishDialog
      .getByRole("button", { name: "Publish website", exact: true })
      .click();
    await publishDialog
      .getByRole("button", { name: "Load latest revision and keep edits" })
      .click();
    await expect(publishDialog.getByRole("status")).toHaveText(
      "Latest revision loaded. Review your edits before saving again.",
    );
    await page
      .getByRole("button", { name: "Publish website", exact: true })
      .click();
    const url = await page
      .getByRole("link", { name: /\/w\// })
      .getAttribute("href");
    await visitor.goto(url!);
    const welcome = visitor.getByText("Celebrate together.");
    await expect(welcome).toBeVisible();
    const left = async (element: typeof welcome) =>
      element.evaluate((node) => node.getBoundingClientRect().left);
    expect(await left(welcome)).toBeCloseTo(
      await left(visitor.getByRole("heading", { level: 1 })),
    );
    expect(
      await left(visitor.getByText("Our families brought us together.")),
    ).toBeCloseTo(
      await left(
        visitor.getByRole("heading", { name: "Wedding events", exact: true }),
      ),
    );
    await page.goto("/livestream");
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole("button", { name: "Add livestream" }).click();
    await page
      .getByRole("combobox", { name: "Event", exact: true })
      .selectOption({ label: "Wedding ceremony" });
    await page.getByLabel("YouTube URL").fill("https://youtu.be/abcdefghijk");
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Add livestream" })
      .click();
    await expect(page.getByText("Livestream added.")).toBeVisible();
    await page.getByRole("button", { name: "View and edit" }).click();
    await page.getByRole("button", { name: "Replace with recording" }).click();
    await expect(page.getByLabel("Playback type")).toHaveValue("RECORDING");
  } finally {
    await visitor.close();
  }
});
