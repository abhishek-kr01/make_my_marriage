import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";

const api = "/api/v1/auth";
const password = "Test1234";

test.skip(
  process.env.AUTH_E2E !== "1",
  "Requires an isolated MongoDB replica set",
);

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
  await expect(page.getByLabel("Name", { exact: true })).toBeFocused();
  await expect(
    page.getByText("Enter your name.", { exact: true }),
  ).toBeVisible();
  await page.getByLabel("Name", { exact: true }).fill("Test Organizer");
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
    name: "Welcome, Test Organizer",
  });
  await expect(welcome).toBeVisible();
  await expect(
    page.getByText(`Signed in as ${email}.`, { exact: false }),
  ).toBeVisible();
  await page.reload();
  await expect(welcome).toBeVisible();

  await page.context().clearCookies({ name: "mmm_access" });
  const refresh = page.waitForResponse(
    (response) => new URL(response.url()).pathname === `${api}/refresh`,
  );
  await page.reload();
  expect((await refresh).status()).toBe(200);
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

  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/login$/);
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
  const account = await registration.json();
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

  expect((await request.post(`${api}/refresh`, { headers })).status()).toBe(
    200,
  );
  expect((await request.get(`${api}/me`)).status()).toBe(200);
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
