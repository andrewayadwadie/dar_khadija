import { defineConfig, devices } from "@playwright/test";

/**
 * "pnpm demo-shop" fills an empty shop with what page-weight.ts and lighthouse.ts look at. The API and both apps have to
 * run already, and stay running: the shop learns of every change.
 */
export default defineConfig({
  testDir: "./e2e",
  testMatch: "demo-shop.ts",
  workers: 1,
  reporter: "list",
  // The browser that Lighthouse uses too.
  use: { ...devices["Desktop Chrome"], channel: "chrome" },
});
