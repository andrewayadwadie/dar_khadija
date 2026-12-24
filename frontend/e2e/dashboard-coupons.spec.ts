import { readFile } from "node:fs/promises";
import { type BrowserContext, expect, type Page, test } from "@playwright/test";
import { expectAccessible, expectToFitEveryWidth, toast } from "./support/admins";
import type { components } from "../packages/api-client/src/schema";
import { api, makeCategory, makeProduct, read } from "./support/catalog";
import { putCode } from "./support/coupons";
import { newPhone, registerCustomer, storefront } from "./support/customer";
import { dashboardUrl, signIn } from "./support/dashboard";
import { checkTrap, tabStops } from "./support/keyboard";
import { fillBag, openShop, orderBag, saveAddress } from "./support/orders";

/** One code per run: a code can never be used twice, not even after its coupon is gone. */
const run = Date.now().toString(36).toUpperCase();
const code = `EID-${run}`;
const name = `عيد الفطر ${run}`;
const pieceName = `عباية الكوبون ${run}`;

let categoryId = 0;
let productId = 0;

test.describe.configure({ mode: "serial" });
test.use({ baseURL: dashboardUrl });

test.beforeAll(async ({ browser }) => {
  const page = await browser.newPage({ baseURL: dashboardUrl });
  await signIn(page);
  categoryId = await makeCategory(page, `قسم الكوبون ${run}`, `Coupon category ${run}`, false);
  productId = await makeProduct(
    page,
    categoryId,
    { ar: pieceName, en: `Coupon abaya ${run}` },
    { stock: 5, picture: true, publish: true, price: 900 },
  );
  await page.close();
});

test.afterAll(async ({ browser }) => {
  const page = await browser.newPage({ baseURL: dashboardUrl });
  await signIn(page);
  expect((await api(page, "DELETE", `/products/${productId}`)).ok()).toBe(true);
  expect((await api(page, "DELETE", `/categories/${categoryId}`)).ok()).toBe(true);
  await page.close();
});

const field = (page: Page, label: string) =>
  page.getByRole("textbox", { name: label, exact: true });
const row = (page: Page, text = code) =>
  page.getByRole("table", { name: "الكوبونات" }).getByRole("row").filter({ hasText: text });
/** One of the actions of a coupon's row. */
async function choose(page: Page, coupon: string, action: string) {
  await page.getByRole("button", { name: `المزيد عن ${coupon}` }).click();
  await page.getByRole("listitem").getByText(action, { exact: true }).click();
}
/** What the button of a table saves. */
async function savedFile(page: Page, table: string) {
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: `تصدير CSV : ${table}` }).click();
  const file = await download;
  return { name: file.suggestedFilename(), text: await readFile(await file.path(), "utf8") };
}

test("she creates a coupon in Arabic and finds it in the list", async ({ page }) => {
  await signIn(page);
  await page.goto("/ar/coupons");
  await page.getByRole("link", { name: "كوبون جديد" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "كوبون جديد" })).toBeVisible();

  // The shop makes a code; then she writes her own, in small letters.
  await page.getByRole("button", { name: "إنشاء كود" }).click();
  await expect(field(page, "الكود")).toHaveValue(/^DK-[A-HJKMNP-Z2-9]{6}$/);
  await field(page, "الكود").fill(code.toLowerCase());
  await field(page, "اسم الكوبون").fill(name);
  await field(page, "نسبة الخصم (٪)").fill("١٢٠");
  await page.getByRole("button", { name: "حفظ الكوبون" }).click();
  await expect(page.getByText("النسبة يجب أن تكون بين ١ و١٠٠.")).toBeVisible();
  await expect(field(page, "نسبة الخصم (٪)")).toBeFocused();

  await field(page, "نسبة الخصم (٪)").fill("٢٠");
  await field(page, "أقصى خصم (ج.م، اختياري)").fill("300");
  await field(page, "أقل مجموع للطلب (ج.م، اختياري)").fill("1000");
  const picker = page.getByRole("combobox", { name: "منتجات مستثناة (اختياري)" });
  await picker.pressSequentially(pieceName);
  await expect(page.getByRole("option", { name: new RegExp(pieceName) })).toBeVisible();
  await picker.press("ArrowDown");
  await picker.press("Enter");
  await picker.press("Escape");
  await expect(page.getByRole("button", { name: `إزالة ${pieceName}` })).toBeVisible();
  await page.getByLabel("يبدأ في").fill("2027-04-01T00:00");
  await page.getByLabel("ينتهي في (اختياري)").fill("2027-04-05T23:59");
  await field(page, "مرات الاستخدام كلها (اختياري)").fill("500");
  await expect(page.getByTestId("coupon-summary")).toHaveText(
    /^خصم ٢٠٪ بحد أقصى ٣٠٠\sج\.م على كل المنتجات، ما عدا منتجاً واحداً، للطلبات من ١٬٠٠٠\sج\.م، من ١ أبريل ٢٠٢٧ إلى ٥ أبريل ٢٠٢٧، مرة واحدة لكل عميلة، وأول ٥٠٠ طلب فقط\.$/,
  );
  await expectAccessible(page);
  await expectToFitEveryWidth(page);

  await page.getByRole("button", { name: "حفظ الكوبون" }).click();
  await expect(toast(page, `حُفظ الكوبون ${code}.`)).toBeVisible();
  await expect(page).toHaveURL("/ar/coupons");
  await expect(row(page)).toContainText(name);
  await expect(row(page)).toContainText("مجدول");
  await expect(row(page)).toContainText("٠ من ٥٠٠");
  await expectAccessible(page);
  await expectToFitEveryWidth(page);

  // By its code in any case, and under its own status only.
  await page.getByRole("searchbox", { name: "بحث", exact: true }).fill(code.toLowerCase());
  await expect(page).toHaveURL(new RegExp(`\\?q=${code.toLowerCase()}$`));
  await expect(row(page)).toBeVisible();
  await page.getByRole("button", { name: "سارٍ", exact: true }).click();
  await expect(page.getByText("لا توجد كوبونات مطابقة.")).toBeVisible();
});

test("a code that is taken is refused at its field", async ({ page }) => {
  await signIn(page);
  await page.goto("/ar/coupons/new");
  await field(page, "الكود").fill(code);
  await field(page, "اسم الكوبون").fill(name);
  await page.getByRole("radio", { name: "شحن مجاني" }).check();
  await page.getByRole("button", { name: "حفظ الكوبون" }).click();
  await expect(page.getByText("الكود مستخدم بالفعل.")).toBeVisible();
  await expect(field(page, "الكود")).toBeFocused();
});

test("a copy has the rules, waits for its own code, and goes for good when nobody used it", async ({
  page,
}) => {
  await signIn(page);
  await page.goto(`/ar/coupons?q=${code}`);
  await choose(page, name, "عمل نسخة");
  await expect(page).toHaveURL(/\/ar\/coupons\/new\?from=\d+$/);
  await expect(field(page, "الكود")).toHaveValue("");
  await expect(field(page, "أقصى خصم (ج.م، اختياري)")).toHaveValue("300");
  await expect(page.getByRole("button", { name: `إزالة ${pieceName}` })).toBeVisible();
  await expect(page.getByRole("switch", { name: "مفعّل" })).not.toBeChecked();
  const copy = `نسخة ${run}`;
  await field(page, "الكود").fill(`COPY-${run}`);
  await field(page, "اسم الكوبون").fill(copy);
  await page.getByRole("button", { name: "حفظ الكوبون" }).click();
  await expect(toast(page, `حُفظ الكوبون COPY-${run}.`)).toBeVisible();
  await expect(row(page, copy)).toContainText("موقوف");

  await page.getByRole("switch", { name: `تفعيل ${copy}` }).check();
  await expect(toast(page, `تم تفعيل ${copy}.`)).toBeVisible();
  await expect(row(page, copy)).toContainText("مجدول");

  await choose(page, copy, "حذف");
  const dialog = page.getByRole("dialog", { name: `حذف ${copy}؟` });
  await expect(dialog.getByText("سيُحذف الكوبون نهائياً.")).toBeVisible();
  await expectAccessible(page);
  await dialog.getByRole("button", { name: "حذف الكوبون" }).click();
  await expect(toast(page, `حُذف ${copy}.`)).toBeVisible();
  await expect(row(page, copy)).toHaveCount(0);
});

test("an older version is not saved over a newer one", async ({ page, context }) => {
  await signIn(page);
  await page.goto(`/ar/coupons?q=${code}`);
  await page.getByRole("link", { name, exact: true }).click();
  await expect(field(page, "الكود")).toHaveValue(code);
  await field(page, "أقصى خصم (ج.م، اختياري)").fill("350");

  const other = await context.newPage();
  await other.goto(page.url());
  await field(other, "نسبة الخصم (٪)").fill("25");
  await other.getByRole("button", { name: "حفظ التغييرات" }).click();
  await expect(toast(other, `حُفظت تغييرات ${name}.`)).toBeVisible();
  await other.close();

  await page.getByRole("button", { name: "حفظ التغييرات" }).click();
  await expect(page.getByRole("row", { name: /قيمة الخصم/ })).toContainText("٢٥");
  await expectAccessible(page);
  await page.getByRole("button", { name: "تطبيق تغييراتي على أحدث نسخة" }).click();
  await expect(field(page, "نسبة الخصم (٪)")).toHaveValue("25");
  await expect(field(page, "أقصى خصم (ج.م، اختياري)")).toHaveValue("350");
  await page.getByRole("button", { name: "حفظ التغييرات" }).click();
  await expect(toast(page, `حُفظت تغييرات ${name}.`)).toBeVisible();
});

test.describe("with shoppers", () => {
  const piece = `عباية التقرير ${run}`;
  const customer = `منى ${run}`;
  let shop: Awaited<ReturnType<typeof openShop>>;
  /** Signed in, with an address in Cairo. */
  let hers: BrowserContext;
  let phone = "";

  test.beforeAll(async ({ browser }) => {
    test.setTimeout(180_000);
    shop = await openShop(browser, { [piece]: 500 });
    hers = await browser.newContext({ baseURL: storefront });
    phone = newPhone();
    await registerCustomer(hers, phone, customer);
    await saveAddress(hers, "المنزل");
  });
  test.afterAll(async () => {
    await hers.close();
    await shop.close();
  });

  const fill = (context: BrowserContext) => fillBag(context, [[shop.piece(piece), 1]]);
  /** The bag page of this browser. */
  async function bagOf(context: BrowserContext) {
    const page = await context.newPage();
    await page.goto(`${storefront}/ar/cart`);
    return {
      page,
      bag: page.getByRole("main"),
      discount: (code: string) =>
        page
          .getByRole("main")
          .locator("dl > div")
          .filter({ hasText: `الخصم (${code})` }),
    };
  }

  test("a code that is switched off waits in her bag until it is on again", async ({
    page,
    browser,
  }) => {
    test.slow();
    const coupon = `موقوف ${run}`;
    const code = await shop.makeCoupon({ name: coupon });
    const context = await browser.newContext({ baseURL: storefront });
    await fill(context);
    await putCode(context, code);
    const { page: shopper, bag, discount } = await bagOf(context);
    await expect(discount(code)).toContainText("−١٠٠ ج.م");

    await signIn(page);
    await page.goto(`/ar/coupons?q=${code}`);
    const active = page.getByRole("switch", { name: `تفعيل ${coupon}` });
    await active.uncheck();
    await expect(toast(page, `تم إيقاف ${coupon}.`)).toBeVisible();
    await shopper.reload();
    await expect(bag.getByText("الكود غير صالح")).toBeVisible();
    await expect(bag.getByRole("button", { name: `إزالة الكود ${code}` })).toBeVisible();
    await expect(discount(code)).toHaveCount(0);

    await active.check();
    await expect(toast(page, `تم تفعيل ${coupon}.`)).toBeVisible();
    await shopper.reload();
    await expect(discount(code)).toContainText("−١٠٠ ج.م");
    await context.close();
  });

  test("an order is one use in the report, fixes the code, and keeps the coupon as archived", async ({
    page,
    browser,
  }) => {
    test.slow();
    const coupon = `تقرير ${run}`;
    const code = await shop.makeCoupon({ name: coupon });
    await fill(hers);
    await putCode(hers, code);
    const number = await orderBag(hers);

    await signIn(page);
    await page.goto(`/ar/coupons?q=${code}`);
    await expect(row(page, coupon)).toContainText("١٠٠ ج.م");
    await expect(row(page, coupon)).toContainText("٤٠٠ ج.م");
    await page.getByRole("link", { name: coupon, exact: true }).click();
    await expect(
      page.getByText("مستخدم في طلبات، لذلك لا يتغيّر الكود ولا نوع الخصم."),
    ).toBeVisible();
    await expect(field(page, "الكود")).toHaveCount(0);
    await expect(page.getByRole("radio", { name: "مبلغ ثابت" })).toHaveCount(0);
    await expectAccessible(page);

    await page.getByRole("link", { name: "التقرير", exact: true }).click();
    await expect(page.getByRole("heading", { level: 1, name: `تقرير ${coupon}` })).toBeVisible();
    const figure = (label: string) =>
      page.locator("dl > div").filter({ has: page.getByText(label, { exact: true }) });
    await expect(figure("مرات الاستخدام")).toContainText("١");
    await expect(figure("الخصم الممنوح")).toContainText("١٠٠ ج.م");
    await expect(figure("المبيعات")).toContainText("٤٠٠ ج.م");
    const uses = page.getByRole("table", { name: "الطلبات بالكوبون" });
    await expect(uses.getByRole("row").filter({ hasText: number })).toContainText(customer);
    await expect(uses).not.toContainText(phone.slice(1));
    await expectAccessible(page);
    await expectToFitEveryWidth(page);
    const file = await savedFile(page, "الطلبات بالكوبون");
    expect(file.name).toBe(`dar-khadija-coupon-${code}-uses.csv`);
    expect(file.text).toContain(number);
    expect(file.text).toContain(customer);
    expect(file.text).not.toContain(phone.slice(1));

    await page.goto("/ar/settings/audit-log");
    await expect(page.getByText("تم تصدير استخدامات كوبون").first()).toBeVisible();

    await page.goto(`/ar/coupons?q=${code}`);
    await choose(page, coupon, "حذف");
    const dialog = page.getByRole("dialog", { name: `حذف ${coupon}؟` });
    await expect(
      dialog.getByText(
        "سيُؤرشف الكوبون ويبقى في الطلبات والتقارير. لا يمكن استخدام الكود مرة أخرى.",
      ),
    ).toBeVisible();
    await dialog.getByRole("button", { name: "أرشفة الكوبون" }).click();
    await expect(toast(page, `أُرشف ${coupon}.`)).toBeVisible();
    await expect(row(page, coupon)).toHaveCount(0);
    await page.getByRole("button", { name: "مؤرشف", exact: true }).click();
    await expect(row(page, coupon)).toContainText("مؤرشف");

    // Nobody can use it any more, and nobody can change it.
    const context = await browser.newContext({ baseURL: storefront });
    await fill(context);
    const refused = await context.request.post(`${storefront}/api/v1/cart/coupon`, {
      data: { code },
    });
    expect(refused.status()).toBe(409);
    await context.close();
    await page.getByRole("link", { name: coupon, exact: true }).click();
    await expect(page.getByText("هذا الكوبون مؤرشف")).toBeVisible();
    await expect(page.getByRole("button", { name: "حفظ التغييرات" })).toHaveCount(0);
  });

  test("fifty codes are one coupon, and each works once", async ({ page, browser }) => {
    test.slow();
    const batch = `حملة ${run}`;
    const prefix = `R${run}`;
    await signIn(page);
    await page.goto("/ar/coupons/new");
    await page.getByRole("radio", { name: "أكواد كثيرة، كل كود لمرة واحدة" }).check();
    await field(page, "بداية الأكواد").fill(prefix.toLowerCase());
    await field(page, "عدد الأكواد").fill("٥٠");
    await field(page, "اسم الكوبون").fill(batch);
    await field(page, "نسبة الخصم (٪)").fill("20");
    await expect(field(page, "مرات الاستخدام كلها (اختياري)")).toHaveCount(0);
    await expect(page.getByTestId("coupon-summary")).toContainText("بـ٥٠ كوداً، كل كود لمرة واحدة");
    await expectAccessible(page);
    await expectToFitEveryWidth(page);
    await page.getByRole("button", { name: "حفظ الكوبون" }).click();
    await expect(toast(page, "تم إنشاء ٥٠ كوداً.")).toBeVisible();
    await expect(page).toHaveURL(/\/ar\/coupons\/\d+\/report$/);

    const codes = page.getByRole("table", { name: "الأكواد" });
    await expect(codes.getByRole("row").filter({ hasText: `${prefix}-` })).toHaveCount(24);
    await expectAccessible(page);
    await expectToFitEveryWidth(page);
    const file = await savedFile(page, "الأكواد");
    expect(file.name).toBe(`dar-khadija-coupon-${prefix}-codes.csv`);
    const all = [...new Set(file.text.match(new RegExp(`${prefix}-[A-HJKMNP-Z2-9]{6}`, "g")))];
    expect(all).toHaveLength(50);
    const [code = ""] = all;

    await fill(hers);
    await putCode(hers, code);
    const number = await orderBag(hers);
    const context = await browser.newContext({ baseURL: storefront });
    await fill(context);
    const again = await context.request.post(`${storefront}/api/v1/cart/coupon`, {
      data: { code },
    });
    expect(again.status()).toBe(409);
    expect(await again.json()).toMatchObject({ code: "COUPON_USED_UP" });
    await context.close();

    // One row, also when she looks for one of its codes.
    await page.goto(`/ar/coupons?q=${code}`);
    await expect(row(page, batch)).toHaveCount(1);
    await expect(row(page, batch)).toContainText(`${prefix}-…`);
    await expect(row(page, batch)).toContainText("٥٠ كوداً");
    await expect(row(page, batch)).toContainText("١ من ٥٠");
    await choose(page, batch, "التقرير");
    await expect(codes.getByRole("row").filter({ hasText: number })).toContainText(code);
  });

  test("a coupon for one customer is refused to another", async ({ page, browser }) => {
    test.slow();
    const code = `ONLY-${run}`;
    await signIn(page);
    await page.goto("/ar/coupons/new");
    await field(page, "الكود").fill(code);
    await field(page, "اسم الكوبون").fill(`اعتذار ${run}`);
    await field(page, "نسبة الخصم (٪)").fill("20");
    await page.getByRole("radio", { name: "عميلات محددات" }).check();
    const picker = page.getByRole("combobox", { name: "العميلات المختارات" });
    const found = page.getByRole("option", { name: new RegExp(customer) });
    // By her name, and by her phone as she would say it.
    await picker.pressSequentially(customer);
    await expect(found).toContainText(`+20${phone}`);
    await picker.fill(`0${phone}`);
    await expect(found).toHaveCount(1);
    await found.click();
    await picker.press("Escape");
    await expect(page.getByRole("button", { name: `إزالة ${customer}` })).toBeVisible();
    expect(page.url()).not.toContain(phone);
    await expectAccessible(page);
    await expectToFitEveryWidth(page);
    await page.getByRole("button", { name: "حفظ الكوبون" }).click();
    await expect(toast(page, `حُفظ الكوبون ${code}.`)).toBeVisible();

    await fill(hers);
    await putCode(hers, code);
    const mine = await bagOf(hers);
    await expect(mine.discount(code)).toContainText("−١٠٠ ج.م");

    const context = await browser.newContext({ baseURL: storefront });
    await registerCustomer(context, newPhone(), "هدى سمير");
    await fill(context);
    const { bag } = await bagOf(context);
    await bag.getByRole("button", { name: "عندكِ كود خصم؟" }).click();
    const box = bag.getByRole("textbox", { name: "كود الخصم" });
    await box.fill(code);
    await bag.getByRole("button", { name: "تطبيق" }).click();
    await expect(box).toHaveAccessibleDescription("الكود غير متاح لحسابكِ");
    await context.close();
  });

  test.describe("every page", () => {
    const names = { used: `عرض مستخدم ${run}`, batch: `أكواد مستخدمة ${run}` };
    let usedId = 0;
    let batchId = 0;

    test.beforeAll(async ({ browser }) => {
      const page = await browser.newPage({ baseURL: dashboardUrl });
      await signIn(page);
      type Rows = components["schemas"]["PagedListOfCouponRow"];
      const idOf = async (coupon: string) =>
        (await read<Rows>(page, `/coupons?q=${encodeURIComponent(coupon)}`)).items[0]?.id ?? 0;
      const usedCode = await shop.makeCoupon({ name: names.used, usageLimit: 500 });
      await shop.makeCoupon({
        name: names.batch,
        code: null,
        codePrefix: `A${run}`,
        codesCount: 30,
      });
      usedId = await idOf(names.used);
      batchId = await idOf(names.batch);
      const { items } = await read<components["schemas"]["PagedListOfCouponCodeRow"]>(
        page,
        `/coupons/${batchId}/codes`,
      );
      for (const each of [usedCode, items[0]?.code ?? ""]) {
        const context = await browser.newContext({ baseURL: storefront });
        await registerCustomer(context, newPhone(), "سلمى عادل");
        await saveAddress(context, "المنزل");
        await fill(context);
        await putCode(context, each);
        await orderBag(context);
        await context.close();
      }
      await page.close();
    });

    // Arabic and light first, as everywhere; then English, then dark.
    for (const [locale, colorScheme] of [
      ["ar", "light"],
      ["en", "light"],
      ["ar", "dark"],
      ["en", "dark"],
    ] as const)
      test(`is accessible and fits, ${locale} ${colorScheme}`, async ({ page }) => {
        test.setTimeout(180_000);
        await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
        await signIn(page);
        for (const screen of [
          `?q=${run}`,
          "/new",
          `/new?from=${batchId}`,
          `/${usedId}`,
          `/${batchId}`,
          `/${usedId}/report`,
          `/${batchId}/report`,
        ])
          await test.step(screen, async () => {
            await page.setViewportSize({ width: 1280, height: 900 });
            await page.goto(`/${locale}/coupons${screen}`);
            await expect(page.locator("html")).toHaveAttribute("data-theme", colorScheme);
            await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
            await expect(
              page.getByRole("status").filter({ hasText: /^(Loading|جارٍ)/ }),
            ).toHaveCount(0);
            await expectAccessible(page);
            await expectToFitEveryWidth(page);
            await page.setViewportSize({ width: 390, height: 844 });
            await expectAccessible(page);
          });
      });

    test("works from the keyboard alone", async ({ page }) => {
      test.slow();
      const typed = `لوحة المفاتيح ${run}`;
      const own = `KEY-${run}`;
      const press = async (role: "link" | "button", label: string, key = "Enter") => {
        await page.getByRole(role, { name: label, exact: true }).focus();
        await page.keyboard.press(key);
      };
      await signIn(page);

      await test.step("she fills in the form and saves it", async () => {
        await page.goto("/ar/coupons");
        await press("link", "كوبون جديد");
        await expect(page.getByRole("heading", { level: 1, name: "كوبون جديد" })).toBeVisible();
        // Every control is in reach, in the order of the page.
        await field(page, "الكود").focus();
        const stops = (await tabStops(page, 60)).join(" | ");
        for (const name of ["اسم الكوبون", "نسبة الخصم", "منتجات مستثناة", "حفظ الكوبون"])
          expect(stops).toContain(name);

        await field(page, "الكود").focus();
        await page.keyboard.type(own);
        await field(page, "اسم الكوبون").focus();
        await page.keyboard.type(typed);
        await field(page, "نسبة الخصم (٪)").focus();
        await page.keyboard.type("15");
        await press("button", "حفظ الكوبون");
        await expect(toast(page, `حُفظ الكوبون ${own}.`)).toBeVisible();
      });

      await test.step("she switches it off", async () => {
        await page.goto(`/ar/coupons?q=${own}`);
        const active = page.getByRole("switch", { name: `تفعيل ${typed}` });
        await active.focus();
        await page.keyboard.press("Space");
        await expect(toast(page, `تم إيقاف ${typed}.`)).toBeVisible();
        await expect(active).not.toBeChecked();
        await expect(active).toBeFocused();
      });

      await test.step("she opens its report from the menu, comes back, and deletes it", async () => {
        const more = `المزيد عن ${typed}`;
        const inMenu = async (action: string) => {
          await press("button", more);
          const entry = page.getByRole("listitem").getByText(action, { exact: true });
          await expect(entry).toBeVisible();
          for (let step = 0; step < 4; step++) {
            await page.keyboard.press("Tab");
            if (await entry.evaluate((element) => element.contains(document.activeElement))) break;
          }
          await expect(entry).toBeFocused();
          await page.keyboard.press("Enter");
        };
        await inMenu("التقرير");
        await expect(page.getByRole("heading", { level: 1, name: `تقرير ${typed}` })).toBeVisible();
        await page.goBack();

        const dialog = page.getByRole("dialog", { name: `حذف ${typed}؟` });
        await inMenu("حذف");
        await expect(dialog).toBeVisible();
        await expectAccessible(page);
        await checkTrap(page, dialog, 4);
        await page.keyboard.press("Escape");
        await expect(dialog).toBeHidden();
        await expect(page.getByRole("button", { name: more })).toBeFocused();
        await inMenu("حذف");
        const confirm = dialog.getByRole("button", { name: "حذف الكوبون" });
        await expect(confirm).toBeEnabled();
        await confirm.focus();
        await page.keyboard.press("Enter");
        await expect(toast(page, `حُذف ${typed}.`)).toBeVisible();
        await expect(row(page, typed)).toHaveCount(0);
      });
    });
  });
});
