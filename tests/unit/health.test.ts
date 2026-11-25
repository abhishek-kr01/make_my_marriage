import { expect, test } from "vitest";

import { GET } from "../../src/app/api/health/route";

test("reports liveness without caching and assigns each request an ID", async () => {
  const response = GET();
  const requestId = response.headers.get("x-request-id");

  expect(response.status).toBe(200);
  expect(response.headers.get("content-type")).toContain("application/json");
  expect(response.headers.get("cache-control")).toBe("no-store");
  expect(requestId).toMatch(
    /^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/,
  );
  expect(GET().headers.get("x-request-id")).not.toBe(requestId);
  await expect(response.json()).resolves.toEqual({ status: "ok" });
});
