import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";

const api = "/api/v1/auth";
const password = "Test1234";

test.skip(
  process.env.AUTH_E2E !== "1",
  "Requires an isolated MongoDB replica set",
);

test("hides a signed-in profile when the browser switches accounts", async ({
  page,
  request,
  baseURL,
}) => {
  const firstEmail = `organizer-${randomUUID()}@example.invalid`;
  const secondEmail = `organizer-${randomUUID()}@example.invalid`;
  const headers = { Origin: baseURL! };
  for (const [actor, email] of [
    [page.request, firstEmail],
    [request, secondEmail],
  ] as const) {
    const signup = await actor.post(`${api}/signup`, {
      headers,
      data: { email, name: "Test Organizer", password },
    });
    expect(signup.status()).toBe(201);
  }
  await page.goto("/account");
  await expect(page.getByRole("heading", { name: "My profile" })).toBeVisible();
  expect(
    (
      await page.request.post(`${api}/login`, {
        headers,
        data: { email: secondEmail, password },
      })
    ).status(),
  ).toBe(200);
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(page).toHaveURL(/\/welcome$/);
  await expect(page.getByRole("heading", { name: "My profile" })).toHaveCount(
    0,
  );
});

test("registers from the homepage, restores a session, and signs out", async ({
  page,
  request,
}) => {
  const email = `organizer-${randomUUID()}@example.com`;
  await page.goto("/");
  await page
    .getByRole("main")
    .getByRole("link", { name: "Start Planning for Free" })
    .click();
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByLabel("Full name", { exact: true })).toBeFocused();
  await expect(
    page.getByText("Enter your name.", { exact: true }),
  ).toBeVisible();
  await page.getByLabel("Full name", { exact: true }).fill("Test Organizer");
  await page.getByLabel("Email").fill(email.toUpperCase());
  await page.getByLabel("Password", { exact: true }).fill("short77");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(
    page.getByText("Use 8 to 128 characters.", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText("Use 8 to 128 characters. Spaces are welcome."),
  ).toBeHidden();
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Create account" }).click();
  const welcome = page.getByRole("heading", {
    name: "Something beautiful is about to begin.",
  });
  await expect(welcome).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Create a wedding" }),
  ).toBeVisible();
  await page.reload();
  await expect(welcome).toBeVisible();

  await page.goto("/login");
  await expect(page).toHaveURL(/\/welcome$/);
  await expect(page.getByRole("button", { name: "Log in" })).toHaveCount(0);
  await page.goto("/signup");
  await expect(page).toHaveURL(/\/welcome$/);
  await expect(
    page.getByRole("button", { name: "Create account" }),
  ).toHaveCount(0);

  await page.context().clearCookies({ name: "mmm_access" });
  const refresh = page.waitForResponse(
    (response) => new URL(response.url()).pathname === `${api}/refresh`,
  );
  await page.goto("/");
  expect((await refresh).status()).toBe(200);
  const setup = page
    .getByRole("main")
    .getByRole("link", { name: "Continue setup" });
  await expect(setup).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Sign in", exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("link", { name: "Start Planning for Free" }),
  ).toHaveCount(0);
  await setup.click();
  await expect(page).toHaveURL(/\/welcome$/);
  await expect(welcome).toBeVisible();

  const cookies = await page.context().cookies();
  const access = cookies.find(({ name }) => name === "mmm_access");
  expect(access).toMatchObject({
    httpOnly: true,
    secure: true,
    sameSite: "Lax",
    path: "/",
  });
  expect(cookies.find(({ name }) => name === "mmm_refresh")).toMatchObject({
    httpOnly: true,
    secure: true,
    sameSite: "Lax",
    path: api,
  });

  await page.goto("about:blank");
  const context = page.context();
  await context.addInitScript(() => {
    Object.defineProperty(navigator, "locks", { value: undefined });
  });
  const otherTab = await context.newPage();
  try {
    let expiredChecks = 0;
    let refreshRequests = 0;
    const bothTabsExpired = Promise.withResolvers<void>();
    await context.route(
      `**${api}/me`,
      async (route) => {
        const response = await route.fetch();
        expect(response.status()).toBe(401);
        if (++expiredChecks === 2) bothTabsExpired.resolve();
        await bothTabsExpired.promise;
        await route.fulfill({ response });
      },
      { times: 2 },
    );
    context.on("request", (request) => {
      if (new URL(request.url()).pathname === `${api}/refresh`) {
        refreshRequests++;
      }
    });
    await context.clearCookies({ name: "mmm_access" });
    await Promise.all([page.goto("/welcome"), otherTab.goto("/welcome")]);
    await expect(welcome).toBeVisible();
    await expect(
      otherTab.getByRole("heading", {
        name: "Something beautiful is about to begin.",
      }),
    ).toBeVisible();
    expect(expiredChecks).toBe(2);
    expect(refreshRequests).toBe(1);
    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL(/\/login$/);
    await expect(otherTab).toHaveURL(/\/login$/);
    await expect(
      otherTab.getByRole("heading", {
        name: "Something beautiful is about to begin.",
      }),
    ).toHaveCount(0);
  } finally {
    await otherTab.close();
  }
  const oldSession = await request.get(`${api}/me`, {
    headers: { Cookie: `mmm_access=${access?.value}` },
  });
  expect(oldSession.status()).toBe(401);
  await expect(oldSession.json()).resolves.toMatchObject({
    error: { code: "SESSION_REVOKED" },
  });

  await page.goto("/welcome");
  await expect(page).toHaveURL(/\/login$/);
  const invitation = page.getByRole("complementary", {
    name: "Sample wedding invitation",
  });
  await expect(invitation).toBeVisible();
  const previewBox = await invitation.boundingBox();
  const formBox = await page.getByRole("main").boundingBox();
  expect(formBox!.x + formBox!.width).toBeLessThanOrEqual(previewBox!.x);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(invitation).toBeHidden();

  const logIn = page.getByRole("button", { name: "Log in" });
  const emailInput = page.getByLabel("Email address");
  const passwordInput = page.getByLabel("Password", { exact: true });
  await logIn.click();
  await expect(emailInput).toBeFocused();
  await expect(
    page.getByText("Enter a valid email address.", { exact: true }),
  ).toBeVisible();
  await emailInput.fill(email);
  await passwordInput.fill("incorrect password");
  await page.getByRole("button", { name: "Show password" }).click();
  await expect(passwordInput).toHaveAttribute("type", "text");
  await page.getByRole("button", { name: "Hide password" }).click();
  await expect(passwordInput).toHaveAttribute("type", "password");
  await logIn.click();
  await expect(page.getByRole("main").getByRole("alert")).toHaveText(
    "The email or password is incorrect.",
  );

  await passwordInput.fill(password);
  await logIn.click();
  await expect(welcome).toBeVisible();
});

test("bounds a stalled refresh without replaying the cookie", async ({
  baseURL,
  page,
  request,
}) => {
  const origin = baseURL ?? "";
  const email = `organizer-${randomUUID()}@example.com`;
  const signup = await page.request.post(`${api}/signup`, {
    headers: { Origin: origin },
    data: { name: "Refresh Organizer", email, password },
  });
  expect(signup.status()).toBe(201);

  const context = page.context();
  await context.addInitScript(() => {
    const timeout = AbortSignal.timeout.bind(AbortSignal);
    AbortSignal.timeout = (ms) =>
      timeout(
        ms === 20_000 && !localStorage.getItem("test-normal-refresh-timeout")
          ? 1_000
          : ms,
      );
  });
  const cookies = await context.cookies();
  const access = cookies.find(({ name }) => name === "mmm_access");
  const refresh = cookies.find(({ name }) => name === "mmm_refresh");
  if (!access || !refresh) throw new Error("Expected session cookies");

  let refreshRequests = 0;
  const serverRotated = Promise.withResolvers<void>();
  context.on("request", (browserRequest) => {
    if (new URL(browserRequest.url()).pathname === `${api}/refresh`) {
      refreshRequests++;
    }
  });
  await context.route(
    `**${api}/refresh`,
    async () => {
      // Rotate on the server and leave the browser request stalled.
      const rotated = await request.post(`${api}/refresh`, {
        headers: { Origin: origin, Cookie: `mmm_refresh=${refresh.value}` },
      });
      expect(rotated.status()).toBe(200);
      serverRotated.resolve();
    },
    { times: 1 },
  );
  await context.clearCookies({ name: "mmm_access" });
  const otherTab = await context.newPage();
  try {
    await Promise.all([page.goto("/welcome"), otherTab.goto("/welcome")]);
    await expect(page).toHaveURL(/\/login$/);
    await expect(otherTab).toHaveURL(/\/login$/);
    await expect(page.getByRole("button", { name: "Log in" })).toBeVisible();
    await expect(
      otherTab.getByRole("button", { name: "Log in" }),
    ).toBeVisible();
    expect(refreshRequests).toBe(1);
    await serverRotated.promise;
    const priorAccess = await request.get(`${api}/me`, {
      headers: { Cookie: `mmm_access=${access.value}` },
    });
    expect(priorAccess.status()).toBe(200);
  } finally {
    await otherTab.close();
  }

  // Only the intentionally stalled request should use the shortened deadline.
  await page.evaluate(() =>
    localStorage.setItem("test-normal-refresh-timeout", "1"),
  );
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page).toHaveURL(/\/welcome$/);
  const welcome = page.getByRole("heading", {
    name: "Something beautiful is about to begin.",
  });
  await expect(welcome).toBeVisible();
  // Remove the access cookie with no protected document running a session check.
  await page.goto("about:blank");
  await context.route(
    `**${api}/refresh`,
    async (route) => {
      // A slow healthy refresh can exceed the first request's test deadline.
      await new Promise((resolve) => setTimeout(resolve, 1_250));
      await route.continue();
    },
    { times: 1 },
  );
  await context.clearCookies({ name: "mmm_access" });
  const healthyRefresh = page.waitForResponse((response) =>
    response.url().endsWith(`${api}/refresh`),
  );
  await page.goto("/welcome", { waitUntil: "commit" });
  expect((await healthyRefresh).status()).toBe(200);
  await expect(welcome).toBeVisible();
  expect(refreshRequests).toBe(2);
});

test("honors the refresh rate limit without requiring sign-in", async ({
  baseURL,
  page,
}) => {
  const signup = await page.request.post(`${api}/signup`, {
    headers: { Origin: baseURL ?? "" },
    data: {
      name: "Rate Limit Organizer",
      email: `organizer-${randomUUID()}@example.com`,
      password,
    },
  });
  expect(signup.status()).toBe(201);
  await page.clock.install();

  let refreshRequests = 0;
  const context = page.context();
  context.on("request", (request) => {
    if (new URL(request.url()).pathname === `${api}/refresh`) refreshRequests++;
  });
  await context.route(
    `**${api}/refresh`,
    (route) =>
      route.fulfill({
        status: 429,
        headers: { "Retry-After": "30" },
        json: { error: { code: "RATE_LIMITED" } },
      }),
    { times: 1 },
  );
  await context.clearCookies({ name: "mmm_access" });
  await page.goto("/welcome");

  const warning = page.getByRole("main").getByRole("alert");
  const retry = page.getByRole("button", { name: "Try again" });
  await expect(warning).toHaveText(
    "Too many session checks. Please wait and try again.",
  );
  expect(refreshRequests).toBe(1);

  const otherTab = await context.newPage();
  try {
    await otherTab.goto("/welcome");
    await expect(otherTab.getByRole("main").getByRole("alert")).toHaveText(
      "Too many session checks. Please wait and try again.",
    );
    await retry.click();
    await expect(warning).toBeVisible();
    expect(refreshRequests).toBe(1);
  } finally {
    await otherTab.close();
  }

  await page.clock.fastForward(30_000);
  await retry.click();
  await expect(
    page.getByRole("heading", {
      name: "Something beautiful is about to begin.",
    }),
  ).toBeVisible();
  expect(refreshRequests).toBe(2);
});

test("validates auth boundaries and revokes reused refresh sessions", async ({
  baseURL,
  request,
}) => {
  const headers = { Origin: baseURL ?? "" };
  const email = `organizer-${randomUUID()}@example.com`;
  const data = { name: "API Organizer", email, password };
  const crossOrigin = await request.post(`${api}/signup`, {
    headers: { Origin: "https://example.com" },
    data,
  });
  expect(crossOrigin.status()).toBe(403);

  const registration = await request.post(`${api}/signup`, { headers, data });
  expect(registration.status()).toBe(201);
  expect(registration.headers()["cache-control"]).toBe("private, no-store");
  const { data: account } = await registration.json();
  expect(account).toMatchObject({
    user: { name: data.name, email },
    membership: null,
    platformOperator: false,
  });
  expect(account.user).not.toHaveProperty("passwordHash");
  const refreshHeader = registration
    .headersArray()
    .find(
      ({ name, value }) =>
        name.toLowerCase() === "set-cookie" && value.startsWith("mmm_refresh="),
    );
  expect(refreshHeader).toBeDefined();
  const oldCookie = refreshHeader?.value.split(";")[0] ?? "";

  const duplicate = await request.post(`${api}/signup`, {
    headers,
    data: { ...data, email: email.toUpperCase() },
  });
  expect(duplicate.status()).toBe(409);
  const badCredentials = await request.post(`${api}/login`, {
    headers,
    data: { email, password: "wrong password" },
  });
  await expect(badCredentials.json()).resolves.toMatchObject({
    error: { code: "INVALID_CREDENTIALS" },
  });

  const login = await request.post(`${api}/login`, {
    headers,
    data: { email, password },
  });
  expect(login.status()).toBe(200);
  await expect(login.json()).resolves.toMatchObject({
    data: { user: { email } },
  });

  // Rotate the original registration session so the replay below addresses that session.
  const refresh = await request.post(`${api}/refresh`, {
    headers: { ...headers, Cookie: oldCookie },
  });
  expect(refresh.status()).toBe(200);
  await expect(refresh.json()).resolves.toMatchObject({
    data: { user: { email } },
  });
  const me = await request.get(`${api}/me`);
  expect(me.status()).toBe(200);
  await expect(me.json()).resolves.toMatchObject({ data: { user: { email } } });
  const currentAccess = (await request.storageState()).cookies.find(
    ({ name }) => name === "mmm_access",
  );
  expect(currentAccess).toBeDefined();
  const replay = await request.post(`${api}/refresh`, {
    headers: { ...headers, Cookie: oldCookie },
  });
  expect(replay.status()).toBe(401);
  await expect(replay.json()).resolves.toMatchObject({
    error: { code: "SESSION_REVOKED" },
  });
  const revoked = await request.get(`${api}/me`, {
    headers: { Cookie: `mmm_access=${currentAccess?.value}` },
  });
  await expect(revoked.json()).resolves.toMatchObject({
    error: { code: "SESSION_REVOKED" },
  });
});
