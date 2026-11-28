import { defineConfig, devices } from "@playwright/test";

const baseURL = "http://127.0.0.1:3100";
const recoveryE2e = process.env.AUTH_RECOVERY_E2E === "1";
const mailE2e =
  recoveryE2e ||
  process.env.ORGANIZER_E2E === "1" ||
  process.env.GUEST_E2E === "1";
const accountE2e = process.env.AUTH_E2E === "1" || mailE2e;
const inboxUrl = "http://127.0.0.1:3195";

export default defineConfig({
  testDir: "./tests/e2e",
  forbidOnly: Boolean(process.env.CI),
  reporter: "list",
  use: { baseURL },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: [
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
      ...(mailE2e && {
        env: {
          RESEND_BASE_URL: inboxUrl,
          RESEND_API_KEY: "local-playwright-only",
        },
      }),
    },
  ],
});
