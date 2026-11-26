import { defineConfig, devices } from "@playwright/test";

const baseURL = "http://127.0.0.1:3100";
const recoveryE2e = process.env.AUTH_RECOVERY_E2E === "1";
const inboxUrl = "http://127.0.0.1:3195";

export default defineConfig({
  testDir: "./tests/e2e",
  forbidOnly: Boolean(process.env.CI),
  reporter: "list",
  use: { baseURL },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: [
    ...(recoveryE2e
      ? [
          {
            command: "node tests/fixtures/recovery-mail-server.mjs",
            url: `${inboxUrl}/inbox`,
          },
        ]
      : []),
    {
      command: "npm run start -- --hostname 127.0.0.1 --port 3100",
      url: `${baseURL}/api/health`,
      ...(recoveryE2e && {
        env: {
          RESEND_BASE_URL: inboxUrl,
          RESEND_API_KEY: "local-playwright-only",
        },
      }),
    },
  ],
});
