import type { BrowserContext, Page } from "@playwright/test";
import type { components } from "../../packages/api-client/src/schema";

type AdminProfile = components["schemas"]["AdminProfile"];
type AdminSettings = components["schemas"]["AdminSettings"];

/** Another port lets the tests run beside a dashboard that is already open on 3001. */
export const dashboardPort = Number(process.env.DASHBOARD_PORT ?? 3001);
export const dashboardUrl = `http://localhost:${dashboardPort}`;

const owner: AdminProfile = {
  id: 1,
  fullName: "ندى سامي",
  email: "nada@example.com",
  role: "Owner",
  permissions: [
    "overview.read",
    "overview.full",
    ...["catalog", "orders", "coupons", "reviews", "customers", "messages", "settings"].flatMap(
      (area) => [`${area}.read`, `${area}.write`],
    ),
    "admins.manage",
    "audit.read",
  ],
  twoFactorEnabled: false,
  twoFactorEnabledAt: null,
  recoveryCodesLeft: null,
  passwordChangedAt: null,
  preferredLocale: null,
  preferredTheme: null,
};

/** A new store, so the overview also shows its warning about the brand email. */
const settings: AdminSettings = {
  contact: {
    brandEmail: null,
    addressAr: null,
    addressEn: null,
    mapUrl: null,
    workingHoursAr: null,
    workingHoursEn: null,
    version: 1,
    savedAt: null,
    savedBy: null,
  },
  phones: [],
  socialLinks: [],
  shipping: {
    freeShippingThreshold: null,
    lowStockThreshold: 5,
    maxOrderTotal: 20000,
    maxOpenOrders: 3,
    returnSummaryAr: null,
    returnSummaryEn: null,
    governorates: [],
    version: 1,
    savedAt: null,
    savedBy: null,
  },
  announcement: {
    textAr: null,
    textEn: null,
    link: null,
    isActive: false,
    startsAt: null,
    endsAt: null,
    version: 1,
    savedAt: null,
    savedBy: null,
  },
  seo: {
    titleAr: null,
    titleEn: null,
    descriptionAr: null,
    descriptionEn: null,
    defaultImageUrl: null,
    version: 1,
    savedAt: null,
    savedBy: null,
  },
};

/** Opens the dashboard without the API, for tests of what surrounds the data. */
export async function pretendSignedIn(context: BrowserContext, admin: Partial<AdminProfile> = {}) {
  await context.addCookies([{ name: "dk_admin_session", value: "1", url: dashboardUrl }]);
  await context.route("**/api/v1/admin/auth/refresh", (route) =>
    route.fulfill({
      json: { accessToken: "pretend", expiresAt: new Date(Date.now() + 900_000).toISOString() },
    }),
  );
  await context.route("**/api/v1/admin/auth/me", (route) =>
    route.fulfill({ json: { ...owner, ...admin } }),
  );
  // The menu asks on every page how many reviews wait, and how many messages are new.
  await context.route("**/api/v1/admin/reviews/counts**", (route) =>
    route.fulfill({ json: { pending: 0, approved: 0, declined: 0 } }),
  );
  await context.route("**/api/v1/admin/messages/counts", (route) =>
    route.fulfill({
      json: { new: 0, inProgress: 0, replied: 0, closed: 0, spam: 0, emailsFail: false },
    }),
  );
  await context.route("**/api/v1/admin/settings", (route) => route.fulfill({ json: settings }));
}

/** The Owner that the running API made from the same two settings. */
export function ownerAccount() {
  const email = process.env.Seed__OwnerEmail;
  const password = process.env.Seed__OwnerPassword;
  if (!email || !password) {
    throw new Error(
      "Set Seed__OwnerEmail and Seed__OwnerPassword to the Owner's account. See specs/001-foundation/quickstart.md",
    );
  }
  return { email, password };
}

/** Fills in the sign-in form, in either language. */
export async function fillSignIn(page: Page, { email, password } = ownerAccount()) {
  await page.getByRole("textbox", { name: /^(البريد الإلكتروني|Email)/ }).fill(email);
  await page.getByLabel(/^(كلمة المرور|Password)$/).fill(password);
  await page.getByRole("button", { name: /^(دخول|Sign in)$/ }).click();
}

/** Signs in for real and waits for the dashboard. */
export async function signIn(page: Page, account = ownerAccount()) {
  await page.goto(`${dashboardUrl}/ar/login`);
  await fillSignIn(page, account);
  await page.waitForURL(`${dashboardUrl}/ar`);
}
