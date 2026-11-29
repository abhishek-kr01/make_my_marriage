import { defineConfig, devices } from "@playwright/test";

const baseURL = "http://127.0.0.1:3100";
const recoveryE2e = process.env.AUTH_RECOVERY_E2E === "1";
const storageE2e =
  process.env.WEBSITE_E2E === "1" || process.env.MEDIA_E2E === "1";
const mailE2e =
  recoveryE2e ||
  process.env.ORGANIZER_E2E === "1" ||
  process.env.GUEST_E2E === "1";
const accountE2e = process.env.AUTH_E2E === "1" || mailE2e || storageE2e;
const inboxUrl = "http://127.0.0.1:3195";

export default defineConfig({
  testDir: "./tests/e2e",
  forbidOnly: Boolean(process.env.CI),
  reporter: "list",
  use: { baseURL },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: [
    ...(storageE2e
      ? [
          {
            command: "node tests/fixtures/website-cover-server.mjs",
            url: "http://127.0.0.1:3196/health",
          },
        ]
      : []),
    ...(mailE2e
      ? [
          {
            command: "node tests/fixtures/recovery-mail-server.mjs",
            url: `${inboxUrl}/inbox`,
          },
        ]
      : []),
    {
      command: accountE2e
        ? "npm run db:migrate && npm run start -- --hostname 127.0.0.1 --port 3100"
        : "npm run start -- --hostname 127.0.0.1 --port 3100",
      url: `${baseURL}/api/health`,
      env: {
        ...(mailE2e && {
          RESEND_BASE_URL: inboxUrl,
          RESEND_API_KEY: "local-playwright-only",
        }),
        ...(storageE2e && {
          R2_FIXTURE_ORIGIN: "http://127.0.0.1:3196",
          R2_BUCKET: "website-covers",
          R2_ACCESS_KEY_ID: "website-fixture-account",
          R2_SECRET_ACCESS_KEY: "local-playwright-cover-key",
        }),
      },
    },
  ],
});
