import AxeBuilder from "@axe-core/playwright";
import { type Browser, expect, type Page, test } from "@playwright/test";
import { dashboardUrl, fillSignIn, signIn } from "./support/dashboard";

// These use the real API, so they run one at a time: see "dashboard-api" in playwright.config.ts.
test.use({ baseURL: dashboardUrl });

interface Account {
  name: string;
  email: string;
  password: string;
}

const adminsPage = "/ar/settings/admins";
const title = (page: Page) => page.getByRole("heading", { level: 1 });
const sidebar = (page: Page) => page.getByRole("navigation", { name: "لوحة التحكم" });
const row = (page: Page, { email }: Account) => page.getByRole("row").filter({ hasText: email });
const toast = (page: Page, text: string) => page.getByRole("status").filter({ hasText: text });
const newPassword = (page: Page) => page.getByLabel("كلمة المرور الجديدة", { exact: true });
const confirmation = (page: Page) => page.getByLabel("تأكيد كلمة المرور", { exact: true });

let accounts = 0;

/** Adds an admin in the open admins page and returns her temporary password. */
async function addAdmin(page: Page, role: "مدير" | "موظف طلبات"): Promise<Account> {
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

async function chooseNewPassword(page: Page, password: string) {
  await newPassword(page).fill(password);
  await confirmation(page).fill(password);
  await page.getByRole("button", { name: "حفظ ومتابعة" }).click();
}

/** Her own device, up to the password page. */
async function firstSignIn(browser: Browser, account: Account) {
  const context = await browser.newContext({ baseURL: dashboardUrl });
  const page = await context.newPage();
  await page.goto("/ar/login");
  await fillSignIn(page, account);
  await expect(page).toHaveURL("/ar/change-password");
  return page;
}

/** Her own device, signed in with a password of her own. */
async function finishedSignIn(browser: Browser, account: Account) {
  const page = await firstSignIn(browser, account);
  account.password = `her-own-${account.email}`;
  await chooseNewPassword(page, account.password);
  await expect(page).toHaveURL("/ar");
  await expect(sidebar(page).getByRole("link").first()).toBeVisible();
  return page;
}

async function expectAccessible(page: Page) {
  // Words that are still fading in have too little contrast.
  for (const word of await page.locator("h1 [data-reveal]").all()) {
    await expect(word).toHaveCSS("opacity", "1");
  }
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
}

async function expectToFitEveryWidth(page: Page) {
  for (const width of [320, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    const extra = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(extra, `at ${width}px`).toBe(0);
  }
}

test("a new OrdersStaff must change her password, then sees only what her role allows", async ({
  page,
  browser,
}) => {
  await signIn(page);
  await page.goto(adminsPage);
  const salma = await addAdmin(page, "موظف طلبات");
  await expect(row(page, salma)).toContainText("بانتظار تغيير كلمة المرور");
  await expect(row(page, salma)).toContainText("لم تدخل بعد");

  const hers = await firstSignIn(browser, salma);
  await expect(title(hers)).toHaveText("اختيار كلمة مرور جديدة");

  // Each rule is checked: the length and the repetition here, the other two by the API.
  const rule = (text: string) => hers.getByRole("listitem").filter({ hasText: text });
  await chooseNewPassword(hers, "short");
  await expect(newPassword(hers)).toBeFocused();
  await expect(rule("١٠ أحرف على الأقل").getByRole("img", { name: "لم يتحقق" })).toBeVisible();
  await newPassword(hers).fill("long-enough-for-her");
  await hers.getByRole("button", { name: "حفظ ومتابعة" }).click();
  await expect(confirmation(hers)).toBeFocused();
  await chooseNewPassword(hers, "1234567890");
  await expect(hers.getByText("هذه الكلمة من كلمات المرور الشائعة. اختاري غيرها.")).toBeVisible();
  await chooseNewPassword(hers, salma.password);
  await expect(hers.getByText("كلمة المرور الجديدة يجب أن تختلف عن الحالية.")).toBeVisible();
  await chooseNewPassword(hers, "long-enough-for-her");
  await expect(hers).toHaveURL("/ar");

  await expect(sidebar(hers).getByRole("link")).toHaveText([
    "نظرة عامة",
    "الطلبات",
    "المنتجاتعرض",
    "الأقسامعرض",
    "العملاء",
    "الرسائل",
  ]);

  // Pages opened by address: no access, and the API is never asked for the data.
  const asked: string[] = [];
  hers.on("request", (request) => asked.push(new URL(request.url()).pathname));
  for (const [path, text] of [
    ["/settings/admins", "صفحة المسؤولون متاحة للمالك فقط."],
    ["/settings/audit-log", "صفحة سجل التغييرات متاحة للمالك فقط."],
    ["/settings/store", "صفحة إعدادات الموقع متاحة للمالك والمدير فقط."],
    ["/coupons", "صفحة الكوبونات متاحة للمالك والمدير فقط."],
  ] as const) {
    await hers.goto(`/ar${path}`);
    await expect(title(hers)).toHaveText("ليس لديك صلاحية لفتح هذه الصفحة");
    await expect(hers.getByText(text)).toBeVisible();
    await expect(hers.getByText(`403 • ${path}`)).toBeVisible();
  }
  expect(asked).not.toContain("/api/v1/admin/users");
  expect(asked).not.toContain("/api/v1/admin/audit-logs");

  // The API refuses her too, whatever the page shows.
  const renewal = await hers.request.post("/api/v1/admin/auth/refresh", {
    headers: { Origin: dashboardUrl },
  });
  const { accessToken } = (await renewal.json()) as { accessToken: string };
  const refused = await hers.request.get("/api/v1/admin/users", {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  expect(refused.status()).toBe(403);

  await page.reload();
  await expect(row(page, salma)).toContainText("نشط");
  await hers.context().close();
});

test("a new role reaches her menu, and suspending her ends her session", async ({
  page,
  browser,
}) => {
  await signIn(page);
  await page.goto(adminsPage);
  const salma = await addAdmin(page, "موظف طلبات");
  const hers = await finishedSignIn(browser, salma);
  await expect(sidebar(hers).getByRole("link", { name: "الكوبونات" })).toHaveCount(0);

  const form = page.getByRole("dialog", { name: "تعديل المسؤول" });
  const edit = async (change: () => Promise<void>) => {
    await page.getByRole("button", { name: `تعديل ${salma.name}` }).click();
    await change();
    await form.getByRole("button", { name: "حفظ التغييرات" }).click();
    await expect(form).toBeHidden();
  };

  await edit(async () => {
    await form.getByLabel("الدور").selectOption({ label: "مدير" });
  });
  await expect(row(page, salma)).toContainText("مدير");
  await hers.reload();
  await expect(sidebar(hers).getByRole("link", { name: "الكوبونات" })).toBeVisible();
  await expect(sidebar(hers).getByRole("link", { name: /إعدادات الموقع/ })).toContainText("عرض");
  await expect(sidebar(hers).getByRole("link", { name: "المسؤولون" })).toHaveCount(0);

  await edit(() => form.getByRole("switch", { name: "الحساب نشط" }).uncheck());
  await expect(row(page, salma)).toContainText("موقوف");
  await hers.reload();
  await expect(hers).toHaveURL(/\/ar\/login/);
  await fillSignIn(hers, salma);
  await expect(hers.getByText("البريد الإلكتروني أو كلمة المرور غير صحيحة.")).toBeVisible();

  await edit(() => form.getByRole("switch", { name: "الحساب نشط" }).check());
  await expect(row(page, salma)).toContainText("نشط");
  await fillSignIn(hers, salma);
  await expect(hers).toHaveURL("/ar");
  await hers.context().close();
});

test("a password reset ends her session and asks for a new password", async ({ page, browser }) => {
  await signIn(page);
  await page.goto(adminsPage);
  const salma = await addAdmin(page, "مدير");
  const hers = await finishedSignIn(browser, salma);

  await page.getByRole("button", { name: `إجراءات أخرى لحساب ${salma.name}` }).click();
  await page.getByRole("button", { name: "إعادة تعيين كلمة المرور" }).click();
  const dialog = page.getByRole("dialog", { name: `إعادة تعيين كلمة مرور ${salma.name}` });
  const password = dialog.getByLabel("كلمة المرور المؤقتة");
  const suggested = await password.inputValue();
  await dialog.getByRole("button", { name: "توليد كلمة جديدة" }).click();
  await expect(password).not.toHaveValue(suggested);
  const temporary = await password.inputValue();
  await dialog.getByRole("button", { name: "إعادة التعيين" }).click();
  await expect(toast(page, `تم تعيين كلمة مرور مؤقتة لحساب ${salma.name}.`)).toBeVisible();
  await expect(dialog).toBeHidden();

  await hers.reload();
  await expect(hers).toHaveURL(/\/ar\/login/);
  await fillSignIn(hers, { ...salma, password: temporary });
  await expect(hers).toHaveURL("/ar/change-password");
  // The sign-in is only in memory, so a reload starts it again.
  await hers.reload();
  await expect(hers).toHaveURL("/ar/login");
  await hers.context().close();
});

test("the form refuses a taken email and protects the last Owner", async ({ page }) => {
  await signIn(page);
  await page.goto(adminsPage);
  const salma = await addAdmin(page, "مدير");

  await page.getByRole("button", { name: "إضافة مسؤول" }).click();
  const add = page.getByRole("dialog", { name: "إضافة مسؤول" });
  const create = add.getByRole("button", { name: "إنشاء الحساب" });
  await create.click();
  await expect(add.getByLabel("الاسم الكامل")).toBeFocused();
  await expect(add.getByText("اكتبي الاسم الكامل.")).toBeVisible();
  await add.getByLabel("الاسم الكامل").fill("سلمى أخرى");
  const email = add.getByLabel("البريد الإلكتروني");
  await email.fill(salma.email.toUpperCase());
  await create.click();
  await expect(add.getByText("يوجد مسؤول آخر بهذا البريد.")).toBeVisible();
  await expect(email).toBeFocused();
  await email.fill(`other-${salma.email}`);
  const temporary = add.getByLabel("كلمة المرور المؤقتة");
  await temporary.fill("1234567890");
  await create.click();
  await expect(add.getByText("هذه الكلمة من كلمات المرور الشائعة. اختاري غيرها.")).toBeVisible();
  await expect(temporary).toBeFocused();
  await add.getByRole("button", { name: "إلغاء" }).click();
  await expect(add).toBeHidden();

  // Her own row is the only Owner's: no reset there, and neither role nor state can change.
  const own = page.getByRole("row").filter({ hasText: "(حسابك)" });
  await own.getByRole("button", { name: /^إجراءات أخرى/ }).click();
  await expect(page.getByRole("link", { name: "تغييرات هذا المسؤول" })).toBeVisible();
  await expect(page.getByRole("button", { name: "إعادة تعيين كلمة المرور" })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await own.getByRole("button", { name: /^تعديل/ }).click();
  const edit = page.getByRole("dialog", { name: "تعديل المسؤول" });
  await expect(edit.getByLabel("الدور").getByRole("option")).toHaveText(["المالك"]);
  const active = edit.getByRole("switch", { name: "الحساب نشط" });
  await active.press("Space");
  await expect(active).toBeChecked();
});

for (const colorScheme of ["light", "dark"] as const) {
  test(`the screens are accessible and fit every width in ${colorScheme}`, async ({
    page,
    browser,
  }) => {
    test.slow();
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    await signIn(page);
    await page.goto(adminsPage);
    const salma = await addAdmin(page, "موظف طلبات");

    for (const [locale, add, edit, more, reset] of [
      ["ar", "إضافة مسؤول", "تعديل", "إجراءات أخرى لحساب", "إعادة تعيين كلمة المرور"],
      ["en", "Add admin", "Edit", "More actions for", "Reset password"],
    ] as const) {
      const open = async () => {
        await page.setViewportSize({ width: 1440, height: 900 });
        await page.goto(`/${locale}/settings/admins`);
        await expect(row(page, salma)).toBeVisible();
      };
      const check = async () => {
        await expectAccessible(page);
        await expectToFitEveryWidth(page);
      };
      await open();
      await check();
      await open();
      await page.getByRole("button", { name: add }).click();
      await expect(page.getByRole("dialog")).toBeVisible();
      await check();
      await open();
      await page.getByRole("button", { name: `${edit} ${salma.name}` }).click();
      await expect(page.getByRole("dialog")).toBeVisible();
      await check();
      await open();
      await page.getByRole("button", { name: `${more} ${salma.name}` }).click();
      await page.getByRole("button", { name: reset }).click();
      await expect(page.getByRole("dialog")).toBeVisible();
      await check();
    }

    const hers = await firstSignIn(browser, salma);
    await hers.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    await chooseNewPassword(hers, "short");
    await expectAccessible(hers);
    await expectToFitEveryWidth(hers);
    await chooseNewPassword(hers, "long-enough-for-her");
    await expect(hers).toHaveURL("/ar");
    for (const locale of ["ar", "en"]) {
      await hers.goto(`/${locale}/settings/admins`);
      await expect(hers.getByText("403 • /settings/admins")).toBeVisible();
      await expectAccessible(hers);
      await expectToFitEveryWidth(hers);
    }
    await hers.context().close();
  });
}
