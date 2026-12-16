import { expect, type Locator, type Page, test } from "@playwright/test";
import { expectAccessible, expectToFitEveryWidth, toast } from "./support/admins";
import { dashboardUrl, signIn } from "./support/dashboard";

/** On the real API, so each test starts by replacing the whole tab with data of its own. */
const contactPage = `${dashboardUrl}/ar/settings/store/contact`;
/** A lost call to the storefront costs at most this long. */
const IN_STORE = { timeout: 60_000 };

const group = (page: Page, name: string) => page.getByRole("group", { name, exact: true });
const saveButton = (page: Page) => page.getByRole("button", { name: "حفظ التغييرات" });
const footer = (page: Page) => page.getByRole("contentinfo");

async function save(page: Page) {
  await saveButton(page).click();
  await expect(toast(page, "تم حفظ التغييرات.")).toBeVisible();
  await expect(saveButton(page)).toBeDisabled();
}

async function addPhone(page: Page, name: string, nameEn: string, number: string) {
  const rows = page.getByRole("list", { name: "أرقام التليفون" }).getByRole("listitem");
  const before = await rows.count();
  await page.getByRole("button", { name: "إضافة رقم" }).click();
  await expect(rows).toHaveCount(before + 1);
  const row = rows.nth(before);
  await row.getByLabel("الاسم بالعربي").fill(name);
  await row.getByLabel("الاسم بالإنجليزي").fill(nameEn);
  await row.getByLabel("الرقم", { exact: true }).fill(number);
  await row.getByRole("checkbox").check();
  return row;
}

async function addLink(page: Page, platform: string, url: string) {
  await page.getByLabel("المنصة").selectOption(platform);
  await page.getByLabel("الرابط", { exact: true }).fill(url);
  await page.getByRole("button", { name: "إضافة رابط" }).click();
  await expect(page.getByLabel("الرابط", { exact: true })).toHaveValue("");
}

async function emptyTab(page: Page) {
  await page.goto(contactPage);
  await expect(page.getByLabel("البريد الإلكتروني للبراند")).toBeVisible();
  const remove = page.getByRole("button", { name: /^حذف / });
  for (let left = await remove.count(); left > 0; left--) {
    await remove.first().click();
    await expect(remove).toHaveCount(left - 1);
  }
  for (const label of [
    "البريد الإلكتروني للبراند",
    "رابط الخريطة",
    "العنوان بالعربي",
    "العنوان بالإنجليزي",
    "مواعيد العمل بالعربي",
    "مواعيد العمل بالإنجليزي",
  ]) {
    await page.getByLabel(label, { exact: true }).fill("");
  }
}

async function fillStore(page: Page) {
  await emptyTab(page);
  await page.getByLabel("البريد الإلكتروني للبراند").fill("hello@example.com");
  await page.getByLabel("رابط الخريطة").fill("https://maps.example.com/store");
  await page.getByLabel("العنوان بالعربي").fill("١٢ شارع التحرير، الدقي، الجيزة");
  await page.getByLabel("العنوان بالإنجليزي").fill("12 Tahrir St, Dokki, Giza");
  await page.getByLabel("مواعيد العمل بالعربي").fill("يومياً من ١٠ ص إلى ١٠ م");
  await page.getByLabel("مواعيد العمل بالإنجليزي").fill("Daily, 10 am to 10 pm");
  const first = await addPhone(page, "خدمة العملاء", "Customer service", "01012345678");
  await first.getByRole("radio").check();
  await addPhone(page, "الطلبات", "Orders", "+20 11 2345 6789");
  await addLink(page, "Instagram", "https://instagram.com/darkhadija");
  await addLink(page, "Facebook", "https://facebook.com/darkhadija");
  await addLink(page, "TikTok", "https://tiktok.com/@darkhadija");
  await save(page);
}

/** The icons of the footer, in their order. */
const socialNames = (page: Page) =>
  footer(page)
    .locator('a[target="_blank"][aria-label]')
    .evaluateAll((links) => links.map((link) => link.getAttribute("aria-label")));

/** Opens the page again until the change is there. */
async function inStore(page: Page, path: string, check: () => Promise<void>) {
  await expect(async () => {
    await page.goto(path);
    await check();
  }).toPass(IN_STORE);
}

async function moveUp(page: Page, handle: Locator) {
  await handle.focus();
  await page.keyboard.press("Space");
  // The next key counts only when the list has noticed the first one.
  await expect(page.getByText(/الأسهم لأعلى ولأسفل للتحريك/)).toBeVisible();
  await page.waitForTimeout(100);
  await page.keyboard.press("ArrowUp");
  await expect(page.getByText(/الموضع ١ من/)).toBeVisible();
  await page.keyboard.press("Enter");
}

test.beforeEach(async ({ page }) => {
  test.slow();
  await signIn(page);
});

test("changes reach both footers", async ({ page, context }) => {
  await fillStore(page);
  const store = await context.newPage();
  const chat = (name: string) => store.getByRole("link", { name, exact: true });

  await inStore(store, "/ar", async () => {
    await expect(chat("اطلبي على واتساب")).toHaveAttribute("href", "https://wa.me/201012345678");
    expect(await socialNames(store)).toEqual(["إنستجرام", "فيسبوك", "تيك توك"]);
  });
  await expect(footer(store)).toContainText("١٢ شارع التحرير، الدقي، الجيزة");
  await expect(footer(store).getByRole("link", { name: "+20 11 2345 6789" })).toHaveAttribute(
    "dir",
    "ltr",
  );
  await expect(store.locator("body")).not.toContainText("hello@example.com");

  await group(page, "الطلبات").getByRole("radio").check();
  await moveUp(page, page.getByRole("button", { name: "تغيير مكان فيسبوك" }));
  await group(page, "تيك توك").getByRole("switch").uncheck();
  await save(page);

  await inStore(store, "/ar", async () => {
    await expect(chat("اطلبي على واتساب")).toHaveAttribute("href", "https://wa.me/201123456789");
    expect(await socialNames(store)).toEqual(["فيسبوك", "إنستجرام"]);
  });
  await inStore(store, "/en", async () => {
    await expect(chat("Order on WhatsApp")).toHaveAttribute("href", "https://wa.me/201123456789");
    expect(await socialNames(store)).toEqual(["Facebook", "Instagram"]);
  });
  await expect(footer(store)).toContainText("12 Tahrir St, Dokki, Giza");

  await page.reload();
  await expect(group(page, "تيك توك").getByRole("switch")).not.toBeChecked();
});

test("an empty store shows no gaps and no WhatsApp button", async ({ page, context }) => {
  await fillStore(page);
  await emptyTab(page);
  await save(page);
  await expect(page.getByText(/لا يوجد رقم واتساب أساسي/)).toBeVisible();

  const store = await context.newPage();
  await inStore(store, "/ar", async () => {
    await expect(store.getByRole("link", { name: "اطلبي على واتساب" })).toHaveCount(0);
    await expect(footer(store).getByRole("heading", { name: "تواصلي معنا" })).toHaveCount(0);
    expect(await socialNames(store)).toEqual([]);
  });

  await page.goto(`${dashboardUrl}/ar`);
  await page.getByRole("link", { name: "إضافة البريد" }).click();
  await expect(page).toHaveURL(contactPage);
});

test("two admins on the same tab: nothing is lost", async ({ page, context }) => {
  await fillStore(page);
  const other = await context.newPage();
  await other.goto(contactPage);
  await other.getByLabel("العنوان بالعربي").fill("شارع النيل، الجيزة");
  await save(other);

  await page.getByLabel("مواعيد العمل بالعربي").fill("كل يوم من ١١ ص");
  await saveButton(page).click();

  const conflict = page.getByRole("alert").filter({ hasText: "حفظ تغييرات على نفس البيانات" });
  await expect(conflict.getByRole("row", { name: /العنوان بالعربي/ })).toContainText("شارع النيل");
  await expect(page.getByLabel("مواعيد العمل بالعربي")).toHaveValue("كل يوم من ١١ ص");
  await expectAccessible(page);
  await page.getByRole("button", { name: "تطبيق تغييراتي على أحدث نسخة" }).click();

  await expect(page.getByLabel("العنوان بالعربي")).toHaveValue("شارع النيل، الجيزة");
  await expect(page.getByLabel("مواعيد العمل بالعربي")).toHaveValue("كل يوم من ١١ ص");
  await save(page);
});

test("asks before unsaved changes are lost", async ({ page }) => {
  await fillStore(page);
  await page.getByLabel("العنوان بالعربي").fill("مكان آخر");
  const questions: string[] = [];
  page.on("dialog", (dialog) => {
    questions.push(dialog.message());
    void (questions.length === 1 ? dialog.dismiss() : dialog.accept());
  });
  const orders = page.getByRole("link", { name: "المسؤولون" });

  await orders.click();
  await expect(page).toHaveURL(contactPage);
  await expect(page.getByLabel("العنوان بالعربي")).toHaveValue("مكان آخر");

  await orders.click();
  await expect(page).toHaveURL(/\/settings\/admins$/);
  expect(questions).toHaveLength(2);
});

for (const colorScheme of ["light", "dark"] as const) {
  test(`is accessible and fits every width, ${colorScheme}`, async ({ page, context }) => {
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    await fillStore(page);
    await expectAccessible(page);
    await expectToFitEveryWidth(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await expectAccessible(page);

    await group(page, "الطلبات").getByLabel("الرقم", { exact: true }).fill("123");
    await saveButton(page).click();
    await expect(page.getByRole("alert").filter({ hasText: "لم تُحفظ التغييرات" })).toBeVisible();
    await expectAccessible(page);

    const store = await context.newPage();
    await store.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    await inStore(store, "/ar", async () => {
      await expect(store.getByRole("link", { name: "اطلبي على واتساب" })).toBeVisible();
    });
    await expectAccessible(store);
    await expectToFitEveryWidth(store);
    await store.setViewportSize({ width: 390, height: 844 });
    await expectAccessible(store);
  });
}
