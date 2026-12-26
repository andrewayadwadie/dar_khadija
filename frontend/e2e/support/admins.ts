import AxeBuilder from "@axe-core/playwright";
import { type Browser, expect, type Page } from "@playwright/test";
import { dashboardUrl, fillSignIn } from "./dashboard";

export interface Account {
  name: string;
  email: string;
  password: string;
}

export const adminsPage = "/ar/settings/admins";
export const row = (page: Page, { email }: Account) =>
  page.getByRole("row").filter({ hasText: email });
export const toast = (page: Page, text: string) =>
  page.getByRole("status").filter({ hasText: text });
export const newPassword = (page: Page) => page.getByLabel("كلمة المرور الجديدة", { exact: true });
export const confirmation = (page: Page) => page.getByLabel("تأكيد كلمة المرور", { exact: true });
export const sidebar = (page: Page) => page.getByRole("navigation", { name: "لوحة التحكم" });

let accounts = 0;

/** Adds an admin in the open admins page and returns her temporary password. */
export async function addAdmin(
  page: Page,
  role: "المالك" | "مدير" | "موظف طلبات",
): Promise<Account> {
  const unique = `${Date.now()}-${++accounts}`;
  const account = { name: `سلمى ${unique}`, email: `salma-${unique}@example.com` };
  await page.getByRole("button", { name: "إضافة مسؤول" }).click();
  const form = page.getByRole("dialog", { name: "إضافة مسؤول" });
  await form.getByLabel("الاسم الكامل").fill(account.name);
  await form.getByLabel("البريد الإلكتروني").fill(account.email);
  await form.getByRole("radio", { name: role }).check();
  const password = await form.getByLabel("كلمة المرور المؤقتة").inputValue();
  await form.getByRole("button", { name: "إنشاء الحساب" }).click();
  await expect(toast(page, `تم إنشاء حساب ${account.name}.`)).toBeVisible();
  await expect(form).toBeHidden();
  return { ...account, password };
}

export async function chooseNewPassword(page: Page, password: string) {
  await newPassword(page).fill(password);
  await confirmation(page).fill(password);
  await page.getByRole("button", { name: "حفظ ومتابعة" }).click();
}

/** Her own device, up to the password page. */
export async function firstSignIn(browser: Browser, account: Account) {
  const context = await browser.newContext({ baseURL: dashboardUrl });
  const page = await context.newPage();
  await page.goto("/ar/login");
  await fillSignIn(page, account);
  await expect(page).toHaveURL("/ar/change-password");
  return page;
}

/** Her own device, signed in with a password of her own. */
export async function finishedSignIn(browser: Browser, account: Account) {
  const page = await firstSignIn(browser, account);
  account.password = `her-own-${account.email}`;
  await chooseNewPassword(page, account.password);
  await expect(page).toHaveURL("/ar");
  await expect(sidebar(page).getByRole("link").first()).toBeVisible();
  return page;
}

export async function expectAccessible(page: Page) {
  await page.mouse.move(0, 0);
  // Words that are still fading in have too little contrast.
  for (const word of await page.locator("h1 [data-reveal]").all()) {
    await expect(word).toHaveCSS("opacity", "1");
  }
  // So have colours and dialogs on their way. A spinner never ends, so it does not count.
  await page.waitForFunction(() =>
    document
      .getAnimations()
      .every(
        (each) =>
          each.effect?.getComputedTiming().endTime === Infinity || each.playState !== "running",
      ),
  );
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
}

export async function expectToFitEveryWidth(page: Page) {
  for (const width of [320, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    const extra = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(extra, `at ${width}px`).toBe(0);
  }
}

/** On a desktop and a phone, and nothing sideways in between. */
export async function expectAccessibleOnEveryScreen(page: Page) {
  await expectAccessible(page);
  await expectToFitEveryWidth(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await expectAccessible(page);
  await page.setViewportSize({ width: 1280, height: 900 });
}
