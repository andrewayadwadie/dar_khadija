import { defineConfig, devices } from "@playwright/test";

/**
 * The browser of infra/test/rehearsal.sh, which starts the whole live server with made-up settings: fills its shop, and
 * holds a page open across a release. Its certificates are its own, and the shop is closed.
 */
export default defineConfig({
  testDir: "./e2e",
  testMatch: ["demo-shop.ts", "rehearsal.ts"],
  workers: 1,
  reporter: "list",
  use: {
    ...devices["Desktop Chrome"],
    actionTimeout: 15_000,
    ignoreHTTPSErrors: true,
    locale: "ar-EG",
    timezoneId: "Africa/Cairo",
  },
});
