import { expect, test } from "@playwright/test";

test("shows the branded home", async ({ page }) => {
  await page.goto("/");

  await expect(page).toHaveTitle("Make My Marriage");
  await expect(
    page.getByRole("heading", { name: "Make My Marriage", level: 1 }),
  ).toBeVisible();
  await expect(
    page.getByText("Plan together. Celebrate together."),
  ).toBeVisible();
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

test("offers a route home from a missing page", async ({ page }) => {
  const response = await page.goto("/missing-page");

  expect(response?.status()).toBe(404);
  await expect(
    page.getByRole("heading", { name: "Page not found" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Back to home" }).click();
  await expect(
    page.getByRole("heading", { name: "Make My Marriage" }),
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
    page.getByRole("heading", { name: "Make My Marriage" }),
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
