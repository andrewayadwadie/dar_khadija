import { type Browser, expect, type Page, test } from "@playwright/test";
import {
  addAdmin,
  adminsPage,
  expectAccessible,
  expectToFitEveryWidth,
  finishedSignIn,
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

for (const colorScheme of ["light", "dark"] as const) {
  test(`the profile is accessible and fits every width in ${colorScheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    await signIn(page);
    for (const [locale, change] of [
      ["en", "Change password"],
      ["ar", "تغيير كلمة المرور"],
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
    }
  });
}
