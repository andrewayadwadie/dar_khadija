import { defineConfig, devices } from "@playwright/test";
import { dashboardPort } from "./e2e/support/dashboard";

const isCi = Boolean(process.env.CI);

/** These change data in the real API, so they share one worker. The others need no API. */
const withApi =
  /(security-headers|storefront-(seo|visits|back-in-stock|home|category|product|reviews|contact|login|account|checkout|bag|favorites|search|filters|motion|a11y)|dashboard-(auth|admins|two-factor|audit-log|profile|search|orders|order-messages|customers|coupons|reviews|messages|find|reports|overview)|settings-(contact|pages|shipping|home|manager|a11y)|catalog-(categories|product|product-list|arrange|lookups|stock|a11y))\.spec\.ts/;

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
    {
      name: "arabic-mobile",
      testIgnore: withApi,
      grepInvert: /@api/,
      use: { ...devices["Pixel 7"] },
    },
    {
      name: "arabic-desktop",
      testIgnore: withApi,
      grepInvert: /@api/,
      use: { ...devices["Desktop Chrome"] },
    },
    {
      name: "dashboard-api",
      testMatch: [withApi, /storefront-shell\.spec\.ts/],
      // The other projects run the shell checks that can run without a live API.
      grep: /^(?!.*\bstorefront-shell\.spec\.ts\b)|@api/,
      workers: 1,
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  webServer: [
    {
      command: "pnpm --filter @dar-khadija/storefront start",
      // It reads the settings from the API, and the API tells it when they change.
      env: {
        NODE_OPTIONS: "--use-system-ca",
        API_URL: process.env.API_URL ?? process.env.API_PROXY_TARGET ?? "",
        REVALIDATION_SECRET: process.env.Storefront__RevalidationSecret ?? "",
        // The build drew the contact page with it, and the running storefront draws it again.
        TURNSTILE_SITE_KEY: process.env.TURNSTILE_SITE_KEY ?? "",
        // The same for the counting of visits. Set it only for storefront-visits, which answers in the place of the counter.
        ANALYTICS_WEBSITE_ID: process.env.ANALYTICS_WEBSITE_ID ?? "",
      },
      url: "http://localhost:3000",
      reuseExistingServer: !isCi,
    },
    {
      command: `pnpm --filter @dar-khadija/dashboard exec next start --port ${dashboardPort}`,
      // It forwards /api to the API, whose development certificate only this machine trusts.
      env: {
        NODE_OPTIONS: "--use-system-ca",
        // For the reports of its own errors.
        API_URL: process.env.API_URL ?? process.env.API_PROXY_TARGET ?? "",
        REVALIDATION_SECRET: process.env.Storefront__RevalidationSecret ?? "",
      },
      // Not an address: without a session every page redirects.
      port: dashboardPort,
      reuseExistingServer: !isCi,
    },
  ],
});
