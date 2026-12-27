import { expect, type Page, test } from "@playwright/test";
import { formatNumber } from "../packages/i18n/src/formatters";
import { expectAccessibleOnEveryScreen } from "./support/admins";
import { newPhone, registerCustomer } from "./support/customer";
import { dashboardUrl, signIn } from "./support/dashboard";
import { tabStops } from "./support/keyboard";
import { answerOneByOne, layoutShift } from "./support/layout-shift";
import { fillBag, openShop, orderBag, saveAddress } from "./support/orders";

test.use({ baseURL: dashboardUrl });

test("finds orders, customers and products without sending the search in any address", async ({
  page,
  browser,
}) => {
  test.setTimeout(120_000);
  const name = "نادرة الشافعي";
  const phone = newPhone();
  const product = "عباية اللافندر";
  const shop = await openShop(browser, { [product]: 490 });
  const customer = await browser.newContext();
  try {
    await registerCustomer(customer, phone, name);
    await saveAddress(customer, "المنزل");
    await fillBag(customer, [[shop.piece(product), 1]]);
    const number = await orderBag(customer);
    await signIn(page);
    const urls: string[] = [];
    page.on("request", (request) =>
      urls.push(decodeURIComponent(request.url().replaceAll("+", " "))),
    );
    const main = page.getByRole("main");
    const search = async (text: string) => {
      const field = page.getByRole("searchbox", { name: "بحث في لوحة التحكم" });
      await field.fill(text);
      await field.press("Enter");
      await expect(page).toHaveURL("/ar/search");
      await expect(main.getByText(text, { exact: true }).first()).toBeVisible();
      await expect(main.locator('table[aria-busy="false"]')).toHaveCount(3);
    };
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 844 });
      await page.goto("/ar");
      if (width === 390)
        await page.getByRole("banner").getByRole("link", { name: "بحث في لوحة التحكم" }).click();
      await search("0" + phone);
      await expect(main.getByRole("link", { name: number })).toBeVisible();
      await expect(main.getByRole("link", { name, exact: true }).first()).toHaveAttribute(
        "href",
        /\/ar\/customers\/\d+$/,
      );
      await search(name);
      await expect(main.getByRole("link", { name: number })).toBeVisible();
      await search(number);
      await expect(main.getByRole("link", { name: number })).toHaveAttribute(
        "href",
        /\/ar\/orders\/\d+$/,
      );
      await search(product);
      await expect(main.getByRole("link", { name: product }).first()).toHaveAttribute(
        "href",
        /\/ar\/catalog\/products\/\d+\/edit$/,
      );
      await page.reload();
      await expect(main.getByText(/اكتبي في مربع البحث/)).toBeVisible();
      await expect(page.getByRole("searchbox", { name: "بحث في لوحة التحكم" })).toHaveValue("");
    }
    for (const text of [phone, name, number, product])
      expect(urls.filter((url) => url.includes(text))).toEqual([]);
  } finally {
    await customer.close();
    await shop.close();
  }
});

const looks = {
  ar: {
    search: "بحث في لوحة التحكم",
    prompt: /^اكتبي في مربع البحث/,
    results: /^نتائج «/,
    none: /^لا توجد نتائج لـ/,
    products: (n: number) => `المنتجات (${formatNumber(n, "ar")})`,
    allProducts: "كل المنتجات المطابقة",
    back: "العودة إلى كل النتائج",
  },
  en: {
    search: "Search the dashboard",
    prompt: /^Type an order number/,
    results: /^Results for/,
    none: /^Nothing found for/,
    products: (n: number) => `Products (${formatNumber(n, "en")})`,
    allProducts: "All matching products",
    back: "Back to all results",
  },
};

test.describe("a search that finds something in every group", () => {
  // Shares what beforeAll makes.
  test.describe.configure({ mode: "default" });
  const word = `جلابية${Date.now().toString(36)}`;
  const pieces = ["بيضاء", "سوداء", "زرقاء", "خضراء", "وردية", "بيج"].map(
    (color) => `${word} ${color}`,
  );
  const name = `رضوى ${word}`;
  const phone = newPhone();
  let shop: Awaited<ReturnType<typeof openShop>>;
  let number: string;

  test.beforeAll(async ({ browser }) => {
    test.setTimeout(120_000);
    shop = await openShop(browser, Object.fromEntries(pieces.map((piece) => [piece, 350])));
    const customer = await browser.newContext();
    await registerCustomer(customer, phone, name);
    await saveAddress(customer, "المنزل");
    await fillBag(customer, [[shop.piece(pieces[0] ?? ""), 1]]);
    number = await orderBag(customer);
    await customer.close();
  });

  test.afterAll(() => shop.close());

  /** Types into the field that has the focus. */
  async function look(page: Page, text: string) {
    await page.keyboard.press("ControlOrMeta+A");
    await page.keyboard.type(text);
    await page.keyboard.press("Enter");
  }

  // Arabic and light first, as everywhere; then English, then dark.
  for (const [locale, colorScheme] of [
    ["ar", "light"],
    ["en", "light"],
    ["ar", "dark"],
    ["en", "dark"],
  ] as const)
    test(`the search works from the keyboard and fits every width, ${locale} ${colorScheme}`, async ({
      browser,
    }) => {
      test.slow();
      const text = looks[locale];
      const context = await browser.newContext({
        baseURL: dashboardUrl,
        viewport: { width: 1280, height: 900 },
        colorScheme,
        reducedMotion: "reduce",
      });
      const page = await context.newPage();
      await signIn(page);
      const main = page.getByRole("main");
      const field = page.getByRole("searchbox", { name: text.search });
      const summary = main.getByText(text.results);

      await page.goto(`/${locale}/search`);
      await expect(page.locator("html")).toHaveAttribute("data-theme", colorScheme);
      await expect(main.getByText(text.prompt)).toBeVisible();
      await expectAccessibleOnEveryScreen(page);

      await field.focus();
      await look(page, `0${phone}`);
      // She reads on where the results begin.
      await expect(summary).toBeFocused();
      await expect(main.getByRole("link", { name: number })).toBeVisible();
      const stops = await tabStops(page, 6);
      expect(stops).toContain(number);
      expect(stops).toContain(name);
      await expectAccessibleOnEveryScreen(page);

      await field.focus();
      await look(page, word);
      await expect(main.getByRole("heading", { name: text.products(6) })).toBeVisible();
      await expect(summary).toBeFocused();
      await expectAccessibleOnEveryScreen(page);
      await main.getByRole("link", { name: text.allProducts }).focus();
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(`/${locale}/search?group=products`);
      await expect(main.getByRole("row")).toHaveCount(7);
      await expect(summary).toBeFocused();
      await expectAccessibleOnEveryScreen(page);
      await main.getByRole("link", { name: text.back }).focus();
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(`/${locale}/search`);
      await expect(summary).toBeFocused();

      await field.focus();
      await look(page, "qqqqzzzz");
      await expect(main.getByText(text.none)).toBeFocused();
      await expectAccessibleOnEveryScreen(page);
      await context.close();
    });

  test("the groups of a search do not move each other while they arrive", async ({ browser }) => {
    test.slow();
    const context = await browser.newContext({ baseURL: dashboardUrl });
    const page = await context.newPage();
    await signIn(page);
    // What moves within half a second of her last key does not count, so the answers come later.
    const turn = await answerOneByOne(
      page,
      ["orders/search", "customers/search", "products/search"],
      { after: 600 },
    );
    const main = page.getByRole("main");
    for (const [order, reducedMotion] of [
      ["downwards", "reduce"],
      ["upwards", "no-preference"],
    ] as const) {
      turn.order = order;
      await page.emulateMedia({ reducedMotion });
      for (const size of [
        { width: 390, height: 844 },
        { width: 1440, height: 900 },
      ])
        for (const [text, found] of [
          [`0${phone}`, main.getByRole("link", { name: number })],
          [word, main.getByRole("link", { name: looks.ar.allProducts })],
        ] as const) {
          await page.setViewportSize(size);
          await page.goto("/ar/search");
          await page.getByRole("searchbox", { name: looks.ar.search }).focus();
          await look(page, text);
          await expect(found).toBeVisible();
          await page.waitForLoadState("networkidle");
          expect(await layoutShift(page), `${text} ${size.width}px ${order}`).toBeLessThan(0.01);
        }
    }
    await context.close();
  });
});
