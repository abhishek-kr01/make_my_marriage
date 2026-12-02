import { createHmac, randomBytes } from "node:crypto";
import { defineConfig, devices } from "@playwright/test";
import { fixtureDatabaseUri } from "./src/server/database/database-target.mjs";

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
const databaseUri = accountE2e
  ? fixtureDatabaseUri(process.env.MONGODB_URI)
  : "";
if (accountE2e && !databaseUri)
  throw new Error(
    "Browser account tests require an explicit loopback replica-set URI.",
  );
process.env.MONGODB_URI = databaseUri ?? "";
process.env.RESEND_BASE_URL = inboxUrl;

const seed = (process.env.MMM_PLAYWRIGHT_SEED ??=
  randomBytes(32).toString("hex"));
const fixtureSecret = (
  name: string,
  encoding: "base64url" | "base64" = "base64url",
) => createHmac("sha256", seed).update(name).digest(encoding);
const fixtureSecrets = {
  AUTH_ACCESS_SECRET: fixtureSecret("access"),
  AUTH_REFRESH_SECRET: fixtureSecret("refresh"),
  CRON_SECRET: fixtureSecret("cron"),
  RECOVERY_EMAIL_KEY: fixtureSecret("recovery"),
  ORGANIZER_EMAIL_KEY: fixtureSecret("organizer"),
  GUEST_EMAIL_KEY: fixtureSecret("guest mail"),
  GUEST_INVITATION_KEY: fixtureSecret("guest link"),
  GALLERY_LINK_KEY: fixtureSecret("gallery"),
  RESEND_WEBHOOK_SECRET: "whsec_" + fixtureSecret("webhook", "base64"),
};
Object.assign(process.env, fixtureSecrets);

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
        ...fixtureSecrets,
        APP_ORIGIN: baseURL,
        MONGODB_URI: databaseUri ?? "",
        GOOGLE_PLACES_API_KEY: "",
        RESEND_BASE_URL: "",
        RESEND_API_KEY: "",
        R2_FIXTURE_ORIGIN: "",
        R2_ACCOUNT_ID: "",
        R2_BUCKET: "",
        R2_ACCESS_KEY_ID: "",
        R2_SECRET_ACCESS_KEY: "",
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
