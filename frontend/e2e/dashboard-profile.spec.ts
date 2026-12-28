import { type Browser, expect, type Page, test } from "@playwright/test";
import {
  addAdmin,
  adminsPage,
  expectAccessible,
  expectToFitEveryWidth,
  finishedSignIn,
  sidebar,
  toast,
} from "./support/admins";
import { dashboardUrl, fillSignIn, signIn } from "./support/dashboard";

// These use the real API, so they run one at a time: see "dashboard-api" in playwright.config.ts.
test.use({ baseURL: dashboardUrl });

const profilePage = "/ar/profile";
const html = (page: Page) => page.locator("html");
const title = (page: Page) => page.getByRole("heading", { level: 1 });
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const field = (page: Page, name: string) => page.getByLabel(name, { exact: true });

const dayInCairo = (date: Date, options: Intl.DateTimeFormatOptions = {}) =>
  new Intl.DateTimeFormat("ar-EG", {
    day: "numeric",
    month: "long",
    timeZone: "Africa/Cairo",
    ...options,
  }).format(date);

async function changePassword(page: Page, current: string, next: string, again = next) {
  await field(page, "كلمة المرور الحالية").fill(current);
  await field(page, "كلمة المرور الجديدة").fill(next);
  await field(page, "تأكيد كلمة المرور الجديدة").fill(again);
  await button(page, "تغيير كلمة المرور").click();
}

/** A new admin on her own device, with her profile open. */
async function openProfile(page: Page, browser: Browser) {
  await signIn(page);
  await page.goto(adminsPage);
  const account = await addAdmin(page, "مدير");
  const hers = await finishedSignIn(browser, account);
  await hers.goto(profilePage);
  await expect(field(hers, "الاسم الكامل")).toHaveValue(account.name);
  return { hers, account };
}

test("her name, language and theme are saved and wait for her on another browser", async ({
  page,
  browser,
}) => {
  const { hers, account } = await openProfile(page, browser);
  await expect(field(hers, "البريد الإلكتروني")).toHaveValue(account.email);
  await expect(field(hers, "البريد الإلكتروني")).not.toBeEditable();

  await field(hers, "الاسم الكامل").fill("  ");
  await button(hers, "حفظ التغييرات").click();
  await expect(hers.getByText("اكتبي الاسم الكامل.")).toBeVisible();

  const name = `${account.name} أحمد`;
  await field(hers, "الاسم الكامل").fill(name);
  await hers.getByRole("radio", { name: "داكن" }).check();
  await button(hers, "حفظ التغييرات").click();
  await expect(toast(hers, "تم حفظ التغييرات.")).toBeVisible();
  await expect(html(hers)).toHaveAttribute("data-theme", "dark");
  await expect(
    hers.getByRole("banner").getByRole("button", { name: `حساب ${name}` }),
  ).toBeVisible();

  // The whole page changes with the language.
  await hers.getByRole("radio", { name: "English" }).check();
  await button(hers, "حفظ التغييرات").click();
  await expect(hers).toHaveURL("/en/profile");
  await expect(html(hers)).toHaveAttribute("dir", "ltr");
  await expect(title(hers)).toHaveText("Profile");

  const elsewhere = await browser.newContext({ baseURL: dashboardUrl, colorScheme: "light" });
  const other = await elsewhere.newPage();
  await other.goto("/ar/login?next=%2Far%2Fprofile");
  await expect(html(other)).toHaveAttribute("data-theme", "light");
  await fillSignIn(other, account);
  await expect(other).toHaveURL("/en/profile");
  await expect(html(other)).toHaveAttribute("data-theme", "dark");
  await expect(field(other, "Full name")).toHaveValue(name);
  await expect(other.getByRole("radio", { name: "English" })).toBeChecked();
  await expect(other.getByRole("radio", { name: "Dark" })).toBeChecked();

  // Back to following the device.
  await other.getByRole("radio", { name: "Same as device" }).check();
  await button(other, "Save changes").click();
  await expect(toast(other, "Changes saved.")).toBeVisible();
  await expect(html(other)).toHaveAttribute("data-theme", "light");

  await elsewhere.close();
  await hers.context().close();
});

test("a new password needs the current one and ends her other sessions", async ({
  page,
  browser,
}) => {
  const { hers, account } = await openProfile(page, browser);
  const elsewhere = await browser.newContext({ baseURL: dashboardUrl });
  const other = await elsewhere.newPage();
  await signIn(other, account);

  // She chose her password a moment ago, so an older date shows that the new one appears.
  const longAgo = new Date("2025-03-05T10:00:00Z");
  await hers.route("**/api/v1/admin/auth/me", async (route) => {
    const response = await route.fetch();
    const json = { ...(await response.json()), passwordChangedAt: longAgo.toISOString() };
    await route.fulfill({ response, json });
  });
  await hers.reload();
  await expect(
    hers.getByText(`آخر تغيير: ${dayInCairo(longAgo, { year: "numeric" })}`),
  ).toBeVisible();
  await hers.unroute("**/api/v1/admin/auth/me");

  const old = account.password;
  const next = `another-${account.email}`;
  await changePassword(hers, "", next);
  await expect(hers.getByText("اكتبي كلمة المرور.")).toBeVisible();
  await changePassword(hers, old, "short");
  await expect(hers.getByText("كلمة المرور أقصر من ١٠ أحرف.")).toBeVisible();
  await changePassword(hers, old, next, `${next}-`);
  await expect(hers.getByText("الكلمتان غير متطابقتين.")).toBeVisible();
  await changePassword(hers, "not-her-password", next);
  await expect(hers.getByText("كلمة المرور الحالية غير صحيحة.")).toBeVisible();
  await changePassword(hers, old, old);
  await expect(hers.getByText("كلمة المرور الجديدة يجب أن تختلف عن الحالية.")).toBeVisible();
  await changePassword(hers, old, "1234567890");
  await expect(hers.getByText("هذه الكلمة من كلمات المرور الشائعة. اختاري غيرها.")).toBeVisible();

  await changePassword(hers, old, next);
  await expect(
    toast(hers, "تم تغيير كلمة المرور، وانتهت جلساتك على الأجهزة الأخرى."),
  ).toBeVisible();
  await expect(
    hers.getByText(`آخر تغيير: ${dayInCairo(new Date())}`, { exact: true }),
  ).toBeVisible();
  await expect(field(hers, "كلمة المرور الحالية")).toHaveValue("");

  // This session continues; the other one ends.
  await hers.reload();
  await expect(field(hers, "الاسم الكامل")).toHaveValue(account.name);
  await other.reload();
  await expect(other).toHaveURL(/\/ar\/login/);
  await fillSignIn(other, { ...account, password: old });
  await expect(other.getByText("البريد الإلكتروني أو كلمة المرور غير صحيحة.")).toBeVisible();
  await fillSignIn(other, { ...account, password: next });
  await expect(other).toHaveURL("/ar");

  await elsewhere.close();
  await hers.context().close();
});

const sessions = (page: Page) => page.getByRole("region", { name: "الجلسات النشطة" });
const sessionRows = (page: Page) => sessions(page).getByRole("listitem");
const endPhone = (page: Page) => button(page, "إنهاء جلسة Safari على iPhone");
const question = (page: Page) => page.getByRole("dialog", { name: "إنهاء هذه الجلسة؟" });

/** She is signed in on a computer, with her profile open, and on her phone. */
async function openOnTwoDevices(page: Page, browser: Browser) {
  const { hers, account } = await openProfile(page, browser);
  const phone = await browser.newContext({
    baseURL: dashboardUrl,
    userAgent:
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Mobile/15E148 Safari/604.1",
  });
  const onPhone = await phone.newPage();
  await signIn(onPhone, account);
  await hers.reload();
  await expect(sessionRows(hers)).toHaveCount(2);
  return { hers, onPhone };
}

test("she ends the session on her phone with the keyboard, and this one goes on", async ({
  page,
  browser,
}) => {
  const { hers, onPhone } = await openOnTwoDevices(page, browser);
  await expect(sessionRows(hers).first()).toContainText("هذا الجهاز");
  await expect(sessionRows(hers).first().getByRole("button")).toHaveCount(0);
  await expect(sessionRows(hers).last()).toContainText("Safari على iPhone");
  await expect(sessionRows(hers).last()).toContainText(/الدخول اليوم .+ · آخر نشاط اليوم/);

  // Escape leaves it as it was and gives the focus back.
  await endPhone(hers).focus();
  await hers.keyboard.press("Enter");
  await expect(question(hers)).toContainText("Safari على iPhone");
  await hers.keyboard.press("Escape");
  await expect(question(hers)).toBeHidden();
  await expect(endPhone(hers)).toBeFocused();
  await expect(sessionRows(hers)).toHaveCount(2);

  await hers.keyboard.press("Enter");
  await expect(question(hers)).toBeVisible();
  const confirm = question(hers).getByRole("button", { name: "إنهاء الجلسة", exact: true });
  await expect(async () => {
    await hers.keyboard.press("Tab");
    await expect(confirm).toBeFocused({ timeout: 100 });
  }).toPass();
  await hers.keyboard.press("Enter");
  await expect(toast(hers, "انتهت الجلسة")).toBeVisible();
  await expect(sessionRows(hers)).toHaveCount(1);
  await expect(sessions(hers)).toContainText("لا توجد جلسات على أجهزة أخرى.");
  await expect(sessions(hers).getByRole("heading", { level: 3 })).toBeFocused();

  // The phone is refused at its next request; this device is not.
  await sidebar(onPhone)
    .getByRole("link", { name: /^المنتجات/ })
    .click();
  await expect(onPhone).toHaveURL(/\/ar\/login/);
  await hers.reload();
  await expect(sessionRows(hers)).toHaveCount(1);

  await onPhone.context().close();
  await hers.context().close();
});

test("a session that ended while the list was open is taken off quietly", async ({
  page,
  browser,
}) => {
  const { hers, onPhone } = await openOnTwoDevices(page, browser);
  await onPhone
    .getByRole("banner")
    .getByRole("button", { name: /^حساب / })
    .click();
  await onPhone
    .getByRole("banner")
    .getByRole("button", { name: "تسجيل الخروج", exact: true })
    .click();
  await expect(onPhone).toHaveURL(/\/ar\/login/);

  await endPhone(hers).click();
  await question(hers).getByRole("button", { name: "إنهاء الجلسة", exact: true }).click();
  await expect(toast(hers, "انتهت الجلسة")).toBeVisible();
  await expect(sessionRows(hers)).toHaveCount(1);

  await onPhone.context().close();
  await hers.context().close();
});

/** With the longest address there is, and a device that nobody knows. */
const someSessions = [
  { browser: "Chrome", system: "Windows", ip: "197.32.10.4", isCurrent: true },
  { browser: "Samsung Internet", system: "Android", ip: "2a02:09b0:4022:a1b2:c3d4:e5f6:a7b8:c9d0" },
  { browser: null, system: null, ip: "41.46.8.120" },
].map((session, index) => ({
  isCurrent: false,
  ...session,
  id: `0b2e4f7a-0000-4000-8000-00000000000${index}`,
  signedInAt: "2026-12-01T08:15:00Z",
  lastActiveAt: "2026-12-02T19:40:00Z",
}));

for (const colorScheme of ["light", "dark"] as const) {
  test(`the profile is accessible and fits every width in ${colorScheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    await signIn(page);
    // The Owner of these tests has a session from each of them, so the list would never be the same.
    await page.route("**/api/v1/admin/auth/sessions", (route) =>
      route.fulfill({ json: someSessions }),
    );
    for (const [locale, change, end] of [
      ["en", "Change password", "End the session Unknown device"],
      ["ar", "تغيير كلمة المرور", "إنهاء جلسة جهاز غير معروف"],
    ] as const) {
      await page.goto(`/${locale}/profile`);
      await button(page, change).click();
      await expect(page.locator("[aria-invalid=true]").first()).toBeVisible();
      await expectAccessible(page);
      await test.info().attach(`profile-${locale}`, {
        body: await page.screenshot({ fullPage: true }),
        contentType: "image/png",
      });
      await expectToFitEveryWidth(page);

      await page.setViewportSize({ width: 390, height: 844 });
      await button(page, end).click();
      await expect(page.getByRole("dialog")).toBeVisible();
      await expectAccessible(page);
      await test.info().attach(`end-session-${locale}`, {
        body: await page.screenshot(),
        contentType: "image/png",
      });
      await page.setViewportSize({ width: 1280, height: 900 });
    }
  });
}
