import { expect, type Page, test } from "@playwright/test";
import {
  type Account,
  addAdmin,
  adminsPage,
  expectAccessible,
  expectToFitEveryWidth,
  finishedSignIn,
  row,
  sidebar,
} from "./support/admins";
import { dashboardUrl, fillSignIn, signIn } from "./support/dashboard";

// These use the real API, so they run one at a time: see "dashboard-api" in playwright.config.ts.
test.use({ baseURL: dashboardUrl });

const logPage = "/ar/settings/audit-log";
const log = (page: Page) => page.getByRole("group", { name: "سجل التغييرات" });
/** Rows of the log itself, not of the opened details. */
const entries = (page: Page, action: string) =>
  log(page)
    .getByRole("row")
    .filter({ has: page.getByText(action, { exact: true }) })
    .filter({ has: page.locator("time") });
const filters = (page: Page) => page.getByRole("form", { name: "الفلاتر" });
const apply = (page: Page) => filters(page).getByRole("button", { name: "تطبيق" }).click();

/** A day in Cairo, as the address has it. */
const cairoDay = (daysFromNow = 0) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo" }).format(
    Date.now() + daysFromNow * 86_400_000,
  );

async function edit(page: Page, { name }: Account, change: { role?: string; suspend?: boolean }) {
  await page.getByRole("button", { name: `تعديل ${name}` }).click();
  const form = page.getByRole("dialog", { name: "تعديل المسؤول" });
  if (change.role) await form.getByLabel("الدور").selectOption({ label: change.role });
  if (change.suspend) await form.getByRole("switch", { name: "الحساب نشط" }).uncheck();
  await form.getByRole("button", { name: "حفظ التغييرات" }).click();
  await expect(form).toBeHidden();
}

test("changes to an admin show who made them, and the old and new values", async ({ page }) => {
  await signIn(page);
  await page.goto(adminsPage);
  const salma = await addAdmin(page, "موظف طلبات");
  await edit(page, salma, { role: "مدير" });
  await expect(row(page, salma)).toContainText("مدير");
  await edit(page, salma, { suspend: true });
  await expect(row(page, salma)).toContainText("موقوف");

  const me = page.waitForResponse("**/api/v1/admin/auth/me");
  await page.goto("/ar");
  const { fullName: owner } = (await (await me).json()) as { fullName: string };
  await sidebar(page).getByRole("link", { name: "سجل التغييرات" }).click();
  await expect(page).toHaveURL(logPage);

  const hers = (action: string) => entries(page, action).filter({ hasText: salma.name });
  await expect(hers("تعديل")).toHaveCount(2);
  await expect(hers("إنشاء")).toContainText("الدور: موظف طلبات");
  // The columns are: time, who, what, on which item.
  await expect(hers("إنشاء").getByRole("cell").nth(1)).toHaveText(owner);
  const [suspended, promoted] = [hers("تعديل").first(), hers("تعديل").last()];
  await expect(suspended).toContainText("نشط");
  await expect(suspended).toContainText("موقوف");
  await expect(promoted).toContainText("الدور: موظف طلبات");

  await promoted.getByRole("button", { name: "عرض التفاصيل" }).click();
  const details = log(page).getByRole("table", { name: "التفاصيل" });
  await expect(details.getByRole("rowheader")).toHaveText(["الدور"]);
  await expect(details.getByRole("deletion")).toHaveText("موظف طلبات");
  await expect(details.getByRole("insertion")).toHaveText("مدير");
  await promoted.getByRole("button", { name: "إخفاء التفاصيل" }).click();
  await expect(details).toHaveCount(0);
});

test("the filters stay in the address", async ({ page, browser }) => {
  await signIn(page);
  await page.goto(adminsPage);
  const salma = await addAdmin(page, "مدير");
  const hers = await finishedSignIn(browser, salma);
  await hers.context().close();

  await page.goto(logPage);
  await expect(entries(page, "إنشاء").filter({ hasText: salma.name })).toHaveCount(1);
  await filters(page).getByLabel("المسؤول").selectOption({ label: salma.name });
  await filters(page).getByLabel("نوع العنصر").selectOption({ label: "مسؤول" });
  await filters(page).getByLabel("من تاريخ").fill(cairoDay(-1));
  await filters(page).getByLabel("إلى تاريخ").fill(cairoDay(1));
  await apply(page);
  await expect(page).toHaveURL(
    new RegExp(`adminId=\\d+&entityType=AdminUser&from=${cairoDay(-1)}&to=${cairoDay(1)}$`),
  );
  // Only what she did herself: the Owner created her account.
  await expect(entries(page, "إنشاء")).toHaveCount(0);
  await expect(entries(page, "تغيير كلمة المرور")).toHaveCount(1);
  await expect(entries(page, "تسجيل دخول").first()).toContainText(salma.name);

  await page.reload();
  await expect(entries(page, "تغيير كلمة المرور")).toHaveCount(1);
  await expect(filters(page).getByLabel("المسؤول").locator("option:checked")).toHaveText(
    salma.name,
  );
  await expect(filters(page).getByLabel("من تاريخ")).toHaveValue(cairoDay(-1));

  // The last day is included, and later days have nothing.
  await filters(page).getByLabel("من تاريخ").fill(cairoDay());
  await filters(page).getByLabel("إلى تاريخ").fill(cairoDay());
  await apply(page);
  await expect(page).toHaveURL(new RegExp(`from=${cairoDay()}&to=${cairoDay()}$`));
  await expect(entries(page, "تغيير كلمة المرور")).toHaveCount(1);
  await filters(page).getByLabel("من تاريخ").fill(cairoDay(1));
  await filters(page).getByLabel("إلى تاريخ").fill(cairoDay(2));
  await apply(page);
  await expect(page.getByText("لا توجد تغييرات بهذه الفلاتر.")).toBeVisible();
  await page.goBack();
  await expect(entries(page, "تغيير كلمة المرور")).toHaveCount(1);

  await filters(page).getByRole("link", { name: "مسح الفلاتر" }).click();
  await expect(page).toHaveURL(logPage);
  await expect(filters(page).getByLabel("من تاريخ")).toHaveValue("");
  await expect(entries(page, "إنشاء").filter({ hasText: salma.name })).toHaveCount(1);
});

test("the pages of a long log are links that keep the filters", async ({ page }) => {
  await signIn(page);
  // A long log is pretended: making one would take many sign-ins.
  await page.route("**/api/v1/admin/audit-log?*", async (route) => {
    const asked = Number(new URL(route.request().url()).searchParams.get("page"));
    const items = Array.from({ length: asked === 1 ? 24 : 6 }, (_, index) => ({
      id: 1000 - (asked - 1) * 24 - index,
      createdAt: "2026-12-16T00:41:00Z",
      category: "SignIn",
      action: "SignedIn",
      adminId: 1,
      adminName: "ندى السيد",
      entityType: "AdminUser",
      entityId: "1",
      changes: null,
      ip: "41.33.120.4",
    }));
    await route.fulfill({ json: { items, page: asked, pageSize: 24, total: 30 } });
  });
  await page.goto(`${logPage}?entityType=AdminUser`);
  const pages = page.getByRole("navigation", { name: "صفحات السجل" });
  await expect(pages.getByRole("status")).toHaveText("عرض ١–٢٤ من ٣٠ تغييراً");
  // 00:41 UTC is 02:41 in Cairo.
  await expect(entries(page, "تسجيل دخول").first()).toContainText(/٠?٢:٤١/);
  await pages.getByRole("link", { name: "التالي" }).click();
  await expect(page).toHaveURL(`${logPage}?entityType=AdminUser&page=2`);
  await expect(pages.getByRole("status")).toHaveText("عرض ٢٥–٣٠ من ٣٠ تغييراً");
  await expect(pages.getByRole("link", { name: "التالي" })).toHaveCount(0);
  await pages.getByRole("link", { name: "السابق" }).click();
  await expect(page).toHaveURL(`${logPage}?entityType=AdminUser`);
});

test("failed sign-ins and the lockout show the name, time and IP address", async ({
  page,
  browser,
}) => {
  await signIn(page);
  await page.goto(adminsPage);
  const salma = await addAdmin(page, "مدير");

  const context = await browser.newContext({ baseURL: dashboardUrl });
  const hers = await context.newPage();
  await hers.goto("/ar/login");
  for (let attempt = 1; attempt <= 5; attempt++) {
    const answer = hers.waitForResponse("**/api/v1/admin/auth/login");
    await fillSignIn(hers, { ...salma, password: `wrong-password-${attempt}` });
    await answer;
  }
  await context.close();

  await page.goto(logPage);
  const failed = entries(page, "محاولة دخول فاشلة").filter({ hasText: salma.name });
  const locked = entries(page, "إيقاف مؤقت للدخول").filter({ hasText: salma.name });
  await expect(failed).toHaveCount(5);
  await expect(locked).toHaveCount(1);
  for (const entry of [failed.first(), locked]) {
    await expect(entry.locator("time")).toHaveAttribute("datetime", /^\d{4}-\d{2}-\d{2}T/);
    await expect(entry.getByText(/^[0-9a-f.:]+$/)).toBeVisible();
  }
});

test("a Manager has no access, and the API is never asked", async ({ page, browser }) => {
  await signIn(page);
  await page.goto(adminsPage);
  const salma = await addAdmin(page, "مدير");
  const hers = await finishedSignIn(browser, salma);
  await expect(sidebar(hers).getByRole("link", { name: "سجل التغييرات" })).toHaveCount(0);

  const asked: string[] = [];
  hers.on("request", (request) => asked.push(new URL(request.url()).pathname));
  await hers.goto(logPage);
  await expect(hers.getByRole("heading", { level: 1 })).toHaveText(
    "ليس لديك صلاحية لفتح هذه الصفحة",
  );
  await expect(hers.getByText("صفحة سجل التغييرات متاحة للمالك فقط.")).toBeVisible();
  expect(asked).toContain("/api/v1/admin/auth/me");
  expect(asked).not.toContain("/api/v1/admin/audit-log");
  await hers.context().close();
});

for (const colorScheme of ["light", "dark"] as const) {
  test(`the log is accessible and fits every width in ${colorScheme}`, async ({ page }) => {
    test.slow();
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    await signIn(page);
    await page.goto(adminsPage);
    await addAdmin(page, "موظف طلبات");

    for (const [locale, show] of [
      ["ar", "عرض التفاصيل"],
      ["en", "Show details"],
    ] as const) {
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto(`/${locale}/settings/audit-log`);
      await page.getByRole("button", { name: show }).first().click();
      await expect(page.getByRole("insertion").first()).toBeVisible();
      await expectAccessible(page);
      await expectToFitEveryWidth(page);
    }
  });
}
