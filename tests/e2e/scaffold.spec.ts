import { expect, test } from "@playwright/test";
import sharp from "sharp";

test("browser workers use the local mail fixture URL", () => {
  expect(process.env.RESEND_BASE_URL).toBe("http://127.0.0.1:3195");
});

test("serves complete public sharing metadata and excludes private routes", async ({
  request,
}) => {
  const origin = "https://makemymarriage.poddarji.com";
  const headers = { "User-Agent": "LinkedInBot/1.0" };
  const image = "/social-card-v1.png";
  const publicPaths = [
    "/",
    "/about",
    "/support",
    "/privacy",
    "/terms",
    "/sample-wedding",
    "/website-themes/royal-traditional",
    "/website-themes/modern-minimal",
    "/website-themes/floral-romance",
  ];
  for (const path of publicPaths) {
    const response = await request.get(path + "?utm_source=linkedin", {
      headers,
    });
    expect(response.ok()).toBe(true);
    const [head] = (await response.text()).split("</head>");
    const canonical = head.match(/rel="canonical" href="([^"]+)"/)?.[1];
    const ogUrl = head.match(/property="og:url" content="([^"]+)"/)?.[1];
    expect(canonical).toBeTruthy();
    expect(new URL(canonical!).href).toBe(new URL(path, origin).href);
    expect(ogUrl).toBe(canonical);
    expect(head).toContain('property="og:type" content="website"');
    expect(head).toContain(`property="og:image" content="${origin}${image}"`);
    expect(head).toContain('property="og:image:width" content="1200"');
    expect(head).toContain('property="og:image:height" content="630"');
    expect(head).toContain('name="twitter:card" content="summary_large_image"');
    expect(head).toMatch(/name="description" content="[^"]{110,180}"/);
    expect(head).not.toContain("article:published_time");
  }

  const card = await request.get(image, { headers });
  expect(card.ok()).toBe(true);
  expect(card.headers()["content-type"]).toBe("image/png");
  expect(await sharp(await card.body()).metadata()).toMatchObject({
    format: "png",
    width: 1200,
    height: 630,
  });

  for (const path of [
    "/login",
    "/organizer-invite",
    "/reset-password",
    "/invite",
    "/invite/test-credential",
    "/gallery/test-credential",
    "/dashboard",
  ]) {
    const response = await request.get(path, { headers });
    const [head] = (await response.text()).split("</head>");
    expect(head).toContain('name="robots" content="noindex, nofollow');
    expect(head).not.toMatch(
      /rel="canonical"|property="og:|name="twitter:|test-credential/,
    );
  }

  const sitemap = await (await request.get("/sitemap.xml")).text();
  expect(
    [...sitemap.matchAll(/<loc>(.*?)<\/loc>/g)].map((entry) => entry[1]),
  ).toEqual(publicPaths.map((path) => origin + path));
  expect(await (await request.get("/robots.txt")).text()).toContain(
    `Sitemap: ${origin}/sitemap.xml`,
  );
});

test("offers a crawlable dashboard demo without a session", async ({
  request,
}) => {
  const homepage = await request.get("/");
  const html = await homepage.text();
  expect(html).toContain('href="/sample-wedding"');
  expect(html).toContain('"@type":"WebSite"');
  const demo = await request.get("/sample-wedding");
  expect(demo.status()).toBe(200);
  expect(demo.headers()["set-cookie"]).toBeUndefined();
  expect(await demo.text()).toContain(
    "All names and figures below are fictional.",
  );
});

test("serves browser protection headers and keeps credential URLs out of referrers", async ({
  request,
}) => {
  const publicPage = await request.get("/");
  const headers = publicPage.headers();
  expect(headers["x-content-type-options"]).toBe("nosniff");
  expect(headers["x-frame-options"]).toBe("DENY");
  expect(headers["x-powered-by"]).toBeUndefined();
  expect(headers["content-security-policy"]).toContain(
    "frame-ancestors 'none'",
  );
  expect(headers["content-security-policy"]).toContain(
    "https://www.youtube-nocookie.com",
  );
  expect(headers["permissions-policy"]).toContain("geolocation=(self)");
  expect(headers["referrer-policy"]).toBe("strict-origin-when-cross-origin");
  for (const path of [
    "/invite",
    "/gallery/sample",
    "/organizer-invite",
    "/reset-password",
  ]) {
    const page = await request.get(path);
    expect(page.headers()["referrer-policy"]).toBe("no-referrer");
  }
});

test("shows the branded home", async ({ page }) => {
  await page.goto("/");

  await expect(page).toHaveTitle("Make My Marriage");
  await expect(
    page.getByRole("heading", {
      name: "Your wedding. Everything in place.",
      level: 1,
    }),
  ).toBeVisible();
  await expect(
    page.getByRole("main").getByText("Plan together. Celebrate together."),
  ).toBeVisible();

  await page.getByRole("link", { name: "See a sample wedding" }).press("Enter");
  await expect(page).toHaveURL(/#sample-wedding$/);
  const workspace = page.getByRole("region", { name: "Aarav & Meera" });
  await expect(workspace).toBeFocused();
  await expect(workspace).toContainText("Sample wedding workspace");
  await expect(workspace.getByText("Mehendi", { exact: true })).toBeVisible();
  await expect(workspace.getByText("Finalize catering menu")).toBeVisible();
  await expect(
    workspace.getByRole("heading", { name: "Guest responses" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Explore the sample workspace" }),
  ).toHaveAttribute("href", "#sample-wedding");
  await expect(page.getByText("99.9%", { exact: true })).toHaveCount(0);
});

test("fits a narrow screen and keeps the light palette", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/");

  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.locator("body")).toHaveCSS(
    "background-color",
    "rgb(250, 248, 245)",
  );
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(320);
});

test("reaches matching account screens from the home navigation", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/");
  const header = page.getByRole("banner");
  await header.getByRole("link", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/login$/);
  await expect(
    page.getByRole("heading", { name: "Welcome back." }),
  ).toBeVisible();
  const invitation = page.getByRole("complementary", {
    name: "Sample wedding invitation",
  });
  await expect(invitation).toBeHidden();

  await page.getByRole("link", { name: "Back to home" }).click();
  await page.locator("summary").filter({ hasText: "Menu" }).press("Enter");
  await page
    .getByRole("navigation", { name: "Mobile navigation" })
    .getByRole("link", { name: "Start Planning for Free" })
    .click();
  await expect(page).toHaveURL(/\/signup$/);
  await expect(
    page.getByRole("heading", { name: "Start planning together." }),
  ).toBeVisible();
  await expect(invitation).toBeHidden();
  await expect(
    page.getByRole("button", { name: "Show password" }),
  ).toBeVisible();

  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(invitation).toBeVisible();
  await page.getByRole("link", { name: "Back to home" }).click();
  await expect(header.getByRole("link", { name: "Sign in" })).toBeVisible();
  await header.getByRole("link", { name: "Start Planning for Free" }).click();
  await expect(page).toHaveURL(/\/signup$/);
  await expect(invitation).toBeVisible();
});

test("opens password recovery from sign-in and signup", async ({ page }) => {
  for (const { path, viewport } of [
    { path: "/login", viewport: { width: 1280, height: 800 } },
    { path: "/signup", viewport: { width: 390, height: 844 } },
  ]) {
    await page.setViewportSize(viewport);
    await page.goto(path);
    const recovery = page.getByRole("link", { name: "Forgot password?" });
    await expect(recovery).toBeVisible();
    await recovery.press("Enter");
    await expect(page).toHaveURL(/\/forgot-password$/);
    await expect(
      page.getByRole("heading", { name: "Forgot your password?" }),
    ).toBeVisible();
    await page.getByRole("link", { name: "Back to sign in" }).click();
    await expect(page).toHaveURL(/\/login$/);
  }
});

test("shows recovery retry timing from the server", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route("**/api/v1/auth/forgot-password", (route) =>
    route.fulfill({
      status: 429,
      headers: { "Retry-After": "2" },
      json: { error: { code: "RATE_LIMITED", message: "Please wait." } },
    }),
  );
  await page.goto("/forgot-password");
  await page.getByLabel("Email address").fill("organizer@example.invalid");
  await page.getByRole("button", { name: "Send reset link" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "Too many reset requests",
  );
  await expect(page.getByRole("button", { name: /Retry in/ })).toBeDisabled();
  await expect(
    page.getByRole("button", { name: "Send reset link" }),
  ).toBeEnabled();
});

test("shows sign-in and recovery actions after a signup conflict", async ({
  page,
}) => {
  await page.route("**/api/v1/auth/signup", (route) =>
    route.fulfill({
      status: 409,
      json: {
        error: { code: "CONFLICT", message: "Could not create account." },
      },
    }),
  );
  await page.goto("/signup");
  await page.getByLabel("Full name").fill("Example Organizer");
  await page.getByLabel("Email address").fill("organizer@example.invalid");
  await page
    .getByLabel("Password", { exact: true })
    .fill("valid test passphrase");
  await page.getByRole("button", { name: "Create account" }).click();
  const alert = page.getByRole("main").getByRole("alert");
  await expect(alert.getByRole("link", { name: "Log in" })).toHaveAttribute(
    "href",
    "/login",
  );
  await expect(
    alert.getByRole("link", { name: "Forgot password?" }),
  ).toHaveAttribute("href", "/forgot-password");
});

test("uses the mobile menu to reach the template previews", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");

  const menu = page.locator("summary").filter({ hasText: "Menu" });
  const navigation = page.getByRole("navigation", {
    name: "Mobile navigation",
  });
  await menu.press("Enter");
  await navigation.getByRole("link", { name: "Templates" }).click();
  await expect(page).toHaveURL(/#templates$/);
  await expect(navigation).toBeHidden();
  await expect(
    page.getByRole("heading", { name: "Royal Traditional" }),
  ).toBeVisible();
  const preview = page.getByRole("button", {
    name: "Preview template · Royal Traditional",
  });
  await preview.press("Enter");
  const dialog = page.getByRole("dialog", {
    name: "Royal Traditional preview",
  });
  await expect(
    dialog.getByText("Wedding ceremony · 14 January, 7:00 PM"),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(preview).toBeFocused();
});

test("tries a sample RSVP and reads a guest FAQ", async ({ page }) => {
  await page.goto("/");

  await page
    .getByRole("button", { name: "Remove an additional guest" })
    .click();
  await page.getByRole("button", { name: "Try sample RSVP" }).click();
  await expect(
    page.getByText("Sample response: 2 attendees in total."),
  ).toBeVisible();
  await page.getByRole("radio", { name: "Decline" }).check();
  await expect(
    page.getByRole("group", { name: "Additional guests" }),
  ).toBeHidden();
  await page.getByRole("button", { name: "Try sample RSVP" }).click();
  await expect(
    page.getByText("Sample response: unable to attend."),
  ).toBeVisible();

  await page
    .locator("summary")
    .filter({ hasText: "Do guests need an account?" })
    .press("Enter");
  await expect(
    page.getByText(
      "Guests can open a personalized invitation and RSVP without creating an account.",
    ),
  ).toBeVisible();
});

test("keeps FAQ keyboard focus below the sticky header", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 640 });
  await page.goto("/");
  await page.evaluate(() => document.fonts.ready);

  await page
    .locator("summary")
    .filter({ hasText: "Does it work on a phone?" })
    .focus();
  for (let step = 0; step < 5; step++) {
    await page.keyboard.press("Shift+Tab");
  }

  const question = page
    .locator("summary")
    .filter({ hasText: "Do guests need an account?" });
  await expect(question).toBeFocused();
  const header = await page.getByRole("banner").boundingBox();
  if (!header) throw new Error("Expected the sticky header to be visible");
  const target = await question.boundingBox();
  expect(target?.y).toBeGreaterThanOrEqual(header.y + header.height);
});

test("skips the public navigation and reflows public information with enlarged text", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/");
  await page.keyboard.press("Tab");
  await expect(
    page.getByRole("link", { name: "Skip to main content" }),
  ).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("main")).toBeFocused();

  for (const route of ["/support", "/invite"]) {
    await page.goto(route);
    await page.getByRole("heading", { level: 1 }).waitFor();
    await page.addStyleTag({ content: "html { font-size: 200%; }" });
    await page.evaluate(() => document.fonts.ready);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(320);
  }
});

test("keeps the sample wedding anchor below a wrapped header", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 844 });
  await page.goto("/");
  await page.addStyleTag({ content: "html { font-size: 200%; }" });
  await page.evaluate(() => document.fonts.ready);

  await page.getByRole("link", { name: "See a sample wedding" }).click();
  await expect(page).toHaveURL(/#sample-wedding$/);
  await expect
    .poll(() =>
      page.locator("#sample-wedding").evaluate((section) => {
        const header = document.querySelector(".home-header");
        return (
          section.getBoundingClientRect().top -
          (header?.getBoundingClientRect().bottom ?? Infinity)
        );
      }),
    )
    .toBeGreaterThanOrEqual(0);
});

test("offers a route home from a missing page", async ({ page }) => {
  const response = await page.goto("/missing-page");

  expect(response?.status()).toBe(404);
  await expect(
    page.getByRole("heading", { name: "Page not found" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Back to home" }).click();
  await expect(
    page.getByRole("heading", { name: "Your wedding. Everything in place." }),
  ).toBeVisible();
});

test("reloads the page after a transient root render error", async ({
  page,
}) => {
  let documentRequests = 0;

  await page.route("**/", async (route) => {
    if (route.request().resourceType() !== "document") {
      return route.continue();
    }
    documentRequests += 1;
    if (documentRequests !== 1) {
      return route.continue();
    }

    const response = await route.fetch();
    // Replace the root layout's Flight element only in this browser's first response.
    // Next's real production boundary handles the rejected server component.
    const html = (await response.text()).replace(
      /self\.__next_f\.push\((\[1,"(?:[^"\\]|\\.)*"\])\)/g,
      (script, serialized: string) => {
        const packet = JSON.parse(serialized) as [number, string];
        const lines = packet[1].split("\n");
        const rootIndex = lines.findIndex((line) => line.startsWith("0:{"));
        if (rootIndex === -1) return script;

        const root = JSON.parse(lines[rootIndex].slice(2)) as {
          t: {
            t: {
              d: { r: [unknown, unknown, unknown, { children: unknown[] }] };
            };
          };
        };
        const children = root.t.t.d.r[3].children;
        expect(children[1]).toEqual(expect.arrayContaining(["$", "html"]));
        children[1] = "$Lfffffe";
        lines[rootIndex] = "0:" + JSON.stringify(root);
        lines.push('fffffe:E{"digest":"scaffold-transient-root-render"}', "");
        packet[1] = lines.join("\n");
        return (
          "self.__next_f.push(" +
          JSON.stringify(packet).replaceAll("<", "\\u003c") +
          ")"
        );
      },
    );
    expect(html).toContain("scaffold-transient-root-render");
    await route.fulfill({
      response,
      body: html,
      contentType: "text/html; charset=utf-8",
    });
  });

  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Something went wrong" }),
  ).toBeVisible();
  await expect(page.getByText("scaffold-transient-root-render")).toHaveCount(0);
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Try again" })).toBeFocused();
  await page.keyboard.press("Enter");

  await expect(
    page.getByRole("heading", { name: "Your wedding. Everything in place." }),
  ).toBeVisible();
  expect(documentRequests).toBe(2);
});

test("serves the documented health response", async ({ request }) => {
  const response = await request.get("/api/health");

  expect(response.status()).toBe(200);
  expect(response.headers()["cache-control"]).toBe("no-store");
  expect(response.headers()["x-request-id"]).toBeTruthy();
  await expect(response.json()).resolves.toEqual({ status: "ok" });
});

test("serves health HEAD with JSON headers and an empty body", async ({
  request,
}) => {
  const response = await request.head("/api/health");
  const headers = response.headers();

  expect(response.status()).toBe(200);
  expect(headers["content-type"]).toContain("application/json");
  expect(headers["cache-control"]).toBe("no-store");
  expect(headers["x-request-id"]).toBeTruthy();
  expect(await response.text()).toBe("");
});

test("advertises health methods in a bodyless OPTIONS response", async ({
  request,
}) => {
  const response = await request.fetch("/api/health", { method: "OPTIONS" });
  const headers = response.headers();

  expect(response.status()).toBe(204);
  expect(headers.allow).toBe("GET, HEAD, OPTIONS");
  expect(headers["cache-control"]).toBe("no-store");
  expect(headers["x-request-id"]).toBeTruthy();
  expect(await response.text()).toBe("");
});

for (const method of ["POST", "PUT", "PATCH", "DELETE"]) {
  test(
    "rejects health " + method + " with a correlated 405 response",
    async ({ request }) => {
      const response = await request.fetch("/api/health", { method });
      const headers = response.headers();
      const requestId = headers["x-request-id"];

      expect(response.status()).toBe(405);
      expect(headers.allow).toBe("GET, HEAD, OPTIONS");
      expect(headers["content-type"]).toContain("application/json");
      expect(headers["cache-control"]).toBe("no-store");
      expect(requestId).toBeTruthy();
      await expect(response.json()).resolves.toEqual({
        error: {
          code: "METHOD_NOT_ALLOWED",
          message: "Method not allowed.",
          requestId,
        },
      });
    },
  );
}
