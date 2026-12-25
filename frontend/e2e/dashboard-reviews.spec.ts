import { type APIRequestContext, expect, type Page, test } from "@playwright/test";
import { expectAccessible, expectToFitEveryWidth, sidebar, toast } from "./support/admins";
import { api, makeCategory, makeProduct } from "./support/catalog";
import { storefront } from "./support/customer";
import { dashboardUrl, signIn } from "./support/dashboard";
import { checkTrap, tabStops } from "./support/keyboard";

const run = Date.now().toString(36);
const productName = `عباية الآراء ${run}`;
const busyName = `فستان الآراء ${run}`;

let categoryId = 0;
let productId = 0;
let busyId = 0;

test.describe.configure({ mode: "serial" });
test.use({ baseURL: dashboardUrl });

test.beforeAll(async ({ browser }) => {
  const page = await browser.newPage({ baseURL: dashboardUrl });
  await signIn(page);
  categoryId = await makeCategory(page, `قسم الآراء ${run}`, `Review category ${run}`, false);
  const make = (ar: string, en: string) =>
    makeProduct(
      page,
      categoryId,
      { ar, en },
      { stock: 5, picture: true, publish: true, price: 900 },
    );
  productId = await make(productName, `Reviewed abaya ${run}`);
  busyId = await make(busyName, `Reviewed dress ${run}`);
  await page.close();
});

test.afterAll(async ({ browser }) => {
  const page = await browser.newPage({ baseURL: dashboardUrl });
  await signIn(page);
  for (const id of [productId, busyId])
    expect((await api(page, "DELETE", `/products/${id}`)).ok()).toBe(true);
  expect((await api(page, "DELETE", `/categories/${categoryId}`)).ok()).toBe(true);
  await page.close();
});

/** A visitor of the shop, known by her own cookie, without the screens. */
async function rate(guest: APIRequestContext, id: number, rating: number, comment?: string) {
  const sent = await guest.put(`${storefront}/api/v1/products/${id}/my-review`, {
    data: { rating, comment },
  });
  expect(sent.ok(), await sent.text()).toBe(true);
}

const table = (page: Page) => page.getByRole("table", { name: "التقييمات" });
const comment = (page: Page, text: string) =>
  table(page).getByRole("button", { name: text, exact: true });
const rowOf = (page: Page, text: string) =>
  table(page)
    .getByRole("row")
    .filter({ has: page.getByRole("button", { name: text, exact: true }) });
const drawer = (page: Page) => page.getByRole("dialog");
const inDrawer = (page: Page, name: string) =>
  drawer(page).getByRole("button", { name, exact: true });
const bar = (page: Page) => page.getByRole("region", { name: "إجراءات على التقييمات المحددة" });
const tab = (page: Page, name: string) =>
  page.getByRole("group", { name: "حالة التقييم" }).getByRole("button", { name });

test("she finds a comment, approves it, features it and leaves a note", async ({
  page,
  playwright,
}) => {
  test.slow();
  const good = `قماش ناعم ${run}`;
  const poor = `المقاس صغير ${run}`;
  const guest = () => playwright.request.newContext();
  const [first, second, third] = await Promise.all([guest(), guest(), guest()]);
  // The newest comes first, so the good one is on top.
  await rate(third, productId, 4);
  await rate(second, productId, 2, poor);
  await rate(first, productId, 5, good);
  await signIn(page);

  await test.step("the menu says how many wait, like the tab", async () => {
    const link = sidebar(page).getByRole("link", { name: /^التقييمات .+ بانتظار المراجعة$/ });
    await link.click();
    await expect(page.getByRole("heading", { level: 1, name: "التقييمات" })).toBeVisible();
    await expect(comment(page, good)).toBeVisible();
    const waiting = (await tab(page, "بانتظار المراجعة").innerText()).match(/[٠-٩٬]+/)?.[0];
    await expect(link).toContainText(`${waiting} بانتظار المراجعة`);
  });

  await test.step("the filters are in the address and stay after a reload", async () => {
    const picker = page.getByRole("combobox", { name: "المنتج" });
    await picker.pressSequentially(productName);
    await page.getByRole("option", { name: new RegExp(productName) }).click();
    await expect(page).toHaveURL(`/ar/reviews?productId=${productId}`);
    await expect(table(page).getByRole("row")).toHaveCount(3);
    await expect(rowOf(page, good)).toContainText(productName);

    await page.getByRole("combobox", { name: "النجوم" }).selectOption({ label: "نجمتان" });
    await expect(comment(page, good)).toBeHidden();
    await expect(comment(page, poor)).toBeVisible();
    await page.reload();
    await expect(comment(page, poor)).toBeVisible();
    await expect(page.getByRole("button", { name: `إزالة ${productName}` })).toBeVisible();
    await page.getByRole("combobox", { name: "النجوم" }).selectOption({ label: "كل النجوم" });
    await expect(comment(page, good)).toBeVisible();

    // Stars that came without a word have nothing to wait for.
    await page.getByRole("checkbox", { name: "بتعليق فقط" }).uncheck();
    await tab(page, "الكل").click();
    await expect(page).toHaveURL(`/ar/reviews?status=All&productId=${productId}&withComment=false`);
    await expect(table(page).getByRole("row")).toHaveCount(4);
    await expect(rowOf(page, "بدون تعليق")).toContainText("معتمد");
    await page.goto(`/ar/reviews?productId=${productId}`);
    await expect(comment(page, good)).toBeVisible();
    await expectAccessible(page);
    await expectToFitEveryWidth(page);
  });

  await test.step("she approves with the keyboard, and the drawer stays open to feature", async () => {
    await comment(page, good).focus();
    await page.keyboard.press("Enter");
    await expect(drawer(page)).toContainText(good);
    const feature = drawer(page).getByRole("switch", { name: "تمييز في الصفحة الرئيسية" });
    await expect(feature).toBeDisabled();
    await checkTrap(page, drawer(page), 6);
    await expectAccessible(page);

    await inDrawer(page, "اعتماد").focus();
    await page.keyboard.press("Enter");
    const decision = drawer(page).getByText(/^القرار: معتمد، /);
    await expect(decision).toBeVisible();
    await expect(page.locator(":focus")).toContainText("القرار: معتمد");
    await feature.focus();
    await page.keyboard.press("Space");
    await expect(feature).toBeChecked();
    await expect(drawer(page).getByText("مميّز", { exact: true })).toBeVisible();
    await expectAccessible(page);
  });

  await test.step("the note is kept for the other admins", async () => {
    await drawer(page).getByRole("textbox", { name: "ملاحظة الإدارة" }).fill("نشكرها برسالة");
    await inDrawer(page, "حفظ الملاحظة").click();
    await expect(toast(page, "تم حفظ الملاحظة")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(drawer(page)).toBeHidden();
    // Its row left the list, so the keyboard is on the one that took its place.
    await expect(comment(page, good)).toBeHidden();
    await expect(comment(page, poor)).toBeFocused();

    await tab(page, "معتمد").click();
    await expect(rowOf(page, good)).toContainText("مميّز");
    await comment(page, good).click();
    await expect(drawer(page).getByRole("textbox", { name: "ملاحظة الإدارة" })).toHaveValue(
      "نشكرها برسالة",
    );
  });

  await test.step("the log says who did what, and nothing of what was written", async () => {
    await page.goto("/ar/settings/audit-log?entityType=Review");
    const log = page.getByRole("table");
    await expect(log.getByRole("row", { name: /تقييم/ }).first()).toBeVisible();
    for (const words of [good, "نشكرها برسالة"]) await expect(page.getByText(words)).toHaveCount(0);
  });
  await Promise.all([first, second, third].map((each) => each.dispose()));
});

test("a comment that changed meanwhile is not decided on unread", async ({ page, playwright }) => {
  const words = (text: string) => `${text} ${run}`;
  const guest = () => playwright.request.newContext();
  const [first, second] = await Promise.all([guest(), guest()]);
  await rate(first, productId, 5, words("أول نص"));
  await rate(second, productId, 4, words("نص ثابت"));
  await signIn(page);
  await page.goto(`/ar/reviews?productId=${productId}`);

  await comment(page, words("أول نص")).click();
  await expect(drawer(page)).toContainText(words("أول نص"));
  await rate(first, productId, 1, words("نص ثانٍ"));
  await inDrawer(page, "اعتماد").click();
  await expect(drawer(page).getByRole("alert")).toContainText("تغيّر هذا التقييم.");
  await expect(inDrawer(page, "اعتماد")).toBeDisabled();
  await expectAccessible(page);
  await inDrawer(page, "إعادة تحميل التقييم").click();
  await expect(drawer(page).getByText(words("نص ثانٍ"))).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(comment(page, words("نص ثانٍ"))).toBeVisible();

  // The same with several at once: the others are decided, and this one says why it was not.
  for (const text of ["نص ثانٍ", "نص ثابت"])
    await rowOf(page, words(text)).getByRole("checkbox").check();
  await expect(bar(page).getByRole("status")).toHaveText("تقييمان محددان");
  await expectAccessible(page);
  await rate(first, productId, 1, words("نص ثالث"));
  await bar(page).getByRole("button", { name: "رفض" }).click();
  const result = page.getByRole("status").filter({ hasText: "تم رفض تقييم واحد." });
  await expect(result.getByRole("listitem")).toHaveCount(1);
  await expect(result.getByRole("listitem")).toContainText("غيّرته صاحبته بعد فتح القائمة.");
  await expect(comment(page, words("نص ثالث"))).toBeVisible();
  await expect(comment(page, words("نص ثابت"))).toBeHidden();
  await expect(bar(page)).toBeHidden();
  await expectAccessible(page);
  await Promise.all([first, second].map((each) => each.dispose()));
});

test("50 comments are decided from one page with two decisions (SC-002)", async ({
  page,
  playwright,
}) => {
  test.slow();
  const all = Array.from({ length: 50 }, (_, at) => `تعليق رقم ${at + 1} ${run}`);
  for (let from = 0; from < all.length; from += 5)
    await Promise.all(
      all.slice(from, from + 5).map(async (text) => {
        const guest = await playwright.request.newContext();
        await rate(guest, busyId, 5, text);
        await guest.dispose();
      }),
    );
  await signIn(page);

  const start = Date.now();
  await page.goto(`/ar/reviews?productId=${busyId}`);
  await expect(comment(page, all[0] as string)).toBeVisible();
  await expect(table(page).getByRole("row")).toHaveCount(51);
  // She ticks the ten she does not want, then takes all that is left.
  for (const text of all.slice(0, 10)) await rowOf(page, text).getByRole("checkbox").check();
  await bar(page).getByRole("button", { name: "رفض" }).click();
  await expect(page.getByText("تم رفض ١٠ تقييمات.")).toBeVisible();
  await expect(table(page).getByRole("row")).toHaveCount(41);
  await page.getByRole("checkbox", { name: "تحديد كل صفوف الصفحة" }).check();
  await expect(bar(page).getByRole("status")).toHaveText("٤٠ تقييماً محدداً");
  await bar(page).getByRole("button", { name: "اعتماد" }).click();
  await expect(page.getByText("تم اعتماد ٤٠ تقييماً.")).toBeVisible();
  await expect(page.getByText("لا توجد تقييمات مطابقة")).toBeVisible();
  const seconds = (Date.now() - start) / 1000;
  test.info().annotations.push({ type: "50 reviews", description: `${seconds.toFixed(1)} s` });
  // The success criterion leaves five minutes; what is not the clicks is hers for reading.
  expect(seconds).toBeLessThan(60);
});

const inboxText = {
  ar: {
    table: "التقييمات",
    all: "تحديد كل صفوف الصفحة",
    bar: "إجراءات على التقييمات المحددة",
    approve: "اعتماد",
    note: "ملاحظة الإدارة",
    product: "المنتج",
  },
  en: {
    table: "Reviews",
    all: "Select every row on this page",
    bar: "Actions for the selected reviews",
    approve: "Approve",
    note: "Admin note",
    product: "Product",
  },
} as const;

// Arabic and light first, as everywhere; then English, then dark.
for (const [locale, colorScheme] of [
  ["ar", "light"],
  ["en", "light"],
  ["ar", "dark"],
  ["en", "dark"],
] as const)
  test(`the inbox works from the keyboard and fits every width, ${locale} ${colorScheme}`, async ({
    page,
    playwright,
  }) => {
    test.slow();
    const text = inboxText[locale];
    const words = [
      `قماش مريح ${locale} ${colorScheme} ${run}`,
      `Soft ${locale} ${colorScheme} ${run}`,
    ];
    for (const said of words) {
      const guest = await playwright.request.newContext();
      await rate(guest, productId, 4, said);
      await guest.dispose();
    }
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    await signIn(page);
    const main = page.getByRole("main");
    const opener = (said = "") => main.getByRole("table").getByRole("button", { name: said });
    /** On a desktop and a phone, and nothing sideways in between. */
    const checkPage = async () => {
      await expectAccessible(page);
      await expectToFitEveryWidth(page);
      await page.setViewportSize({ width: 390, height: 844 });
      await expectAccessible(page);
      await page.setViewportSize({ width: 1280, height: 900 });
    };

    await test.step("the list", async () => {
      await page.goto(`/${locale}/reviews?productId=${productId}`);
      await expect(page.locator("html")).toHaveAttribute("data-theme", colorScheme);
      await expect(main.getByRole("table", { name: text.table })).toBeVisible();
      await expect(opener(words[0])).toBeVisible();
      await checkPage();
      await main.getByRole("combobox", { name: text.product }).focus();
      expect((await tabStops(page, 20)).join(" | ")).toContain(words[1]);
    });

    await test.step("one of them in the drawer", async () => {
      await opener(words[0]).focus();
      await page.keyboard.press("Enter");
      const open = page.getByRole("dialog");
      await expect(open.getByRole("textbox", { name: text.note })).toBeVisible();
      await checkPage();
      await checkTrap(page, open, 6);
      await page.keyboard.press("Escape");
      await expect(open).toBeHidden();
      await expect(opener(words[0])).toBeFocused();
    });

    await test.step("both of them at once", async () => {
      await main.getByRole("checkbox", { name: text.all }).focus();
      await page.keyboard.press("Space");
      const actions = page.getByRole("region", { name: text.bar });
      await expect(actions.getByRole("status")).toBeVisible();
      await checkPage();
      await actions.getByRole("button", { name: text.approve, exact: true }).focus();
      await page.keyboard.press("Enter");
      await expect(opener(words[0])).toHaveCount(0);
      await expect(opener(words[1])).toHaveCount(0);
      await checkPage();
    });
  });
