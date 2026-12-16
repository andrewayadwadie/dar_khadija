import { defineConfig, devices } from "@playwright/test";

const isCi = Boolean(process.env.CI);

/** Runs against production builds: "API_PROXY_TARGET=https://localhost:7001 pnpm build" first. */
export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: isCi,
  retries: isCi ? 1 : 0,
  reporter: isCi ? [["github"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: "http://localhost:3000",
    locale: "ar-EG",
    timezoneId: "Africa/Cairo",
    trace: "retain-on-failure",
  },
  projects: [
    { name: "arabic-mobile", use: { ...devices["Pixel 7"] } },
    { name: "arabic-desktop", use: { ...devices["Desktop Chrome"] } },
  ],
  webServer: [
    {
      command: "pnpm --filter @dar-khadija/storefront start",
      url: "http://localhost:3000",
      reuseExistingServer: !isCi,
    },
    {
      command: "pnpm --filter @dar-khadija/dashboard start",
      // It forwards /api to the API, whose development certificate only this machine trusts.
      env: { NODE_OPTIONS: "--use-system-ca" },
      // Not an address: without a session every page redirects.
      port: 3001,
      reuseExistingServer: !isCi,
    },
  ],
});
