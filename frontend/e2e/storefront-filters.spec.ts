import { devices, expect, type Page, test } from "@playwright/test";
import type { components } from "../packages/api-client/src/schema";
import { api, makeCategory, makeProduct, read } from "./support/catalog";
import { dashboardUrl, signIn } from "./support/dashboard";
import { inStore } from "./support/storefront";

type ProductView = components["schemas"]["ProductView"];
type Lookup = { id: number; slug: string; nameAr: string; code?: string | null; isActive: boolean };

const storefront = process.env.HOME_STOREFRONT_URL ?? "http://localhost:3000";
const products: number[] = [];
let categoryId = 0;
let path = "";
let colors: [Lookup, Lookup];

// One shelf for the whole file instead of one per test.
test.describe.configure({ mode: "default" });
test.use({ baseURL: dashboardUrl });

/** Four dresses: two colours, two sizes, prices from 500 to 2000, and one of them on sale. */
test.beforeAll(async ({ browser }) => {
  const page = await browser.newPage({ baseURL: dashboardUrl });
  await signIn(page);
  const run = Date.now().toString(36);
  categoryId = await makeCategory(page, "فساتين للتصفية", `Filtered dresses ${run}`, false);
  const active = async (kind: string) =>
    (await read<Lookup[]>(page, `/lookups/${kind}`)).filter((lookup) => lookup.isActive);
  colors = (await active("colors")).slice(0, 2) as [Lookup, Lookup];
  const sizes = await active("sizes");
  const size = (code: string) => sizes.find((each) => each.code === code)?.id ?? 0;

  const shelf = [
    { ar: "فستان أول", price: 500, color: colors[0], size: size("M") },
    { ar: "فستان تاني", price: 900, color: colors[0], size: size("L"), compareAtPrice: 1200 },
    { ar: "فستان تالت", price: 1500, color: colors[1], size: size("M") },
    { ar: "فستان رابع", price: 2000, color: colors[1], size: size("L") },
  ];
  for (const [index, { ar, price, color, size: sizeId, compareAtPrice }] of shelf.entries()) {
    const id = await makeProduct(
      page,
      categoryId,
      { ar, en: `Filtered dress ${run} ${index}` },
      { stock: 0, picture: true, price, compareAtPrice },
    );
    products.push(id);
    const { rowVersion } = await read<ProductView>(page, `/products/${id}`);
    const saved = await api(page, "PUT", `/products/${id}/variants`, {
      rowVersion,
      colorIds: [color.id],
      sizeIds: [sizeId],
      rows: [{ colorId: color.id, sizeId, sku: null, stockQuantity: 8, isActive: true }],
    });
    expect(saved.ok(), `variants: ${await saved.text()}`).toBe(true);
    const published = await api(page, "POST", `/products/${id}/publish`);
    expect(published.ok(), await published.text()).toBe(true);
  }
  const { slug } = await read<components["schemas"]["CategoryView"]>(
    page,
    `/categories/${categoryId}`,
  );
  path = `${storefront}/ar/c/${slug}`;
  await inStore(page, path, () =>
    expect(page.getByRole("article")).toHaveCount(4, { timeout: 2000 }),
  );
  await page.close();
});

test.afterAll(async ({ browser }) => {
  const page = await browser.newPage({ baseURL: dashboardUrl });
  await signIn(page);
  for (const id of products.splice(0))
    expect((await api(page, "DELETE", `/products/${id}`)).ok()).toBe(true);
  expect((await api(page, "DELETE", `/categories/${categoryId}`)).ok()).toBe(true);
  await page.close();
});

const drawer = (page: Page) => page.getByRole("dialog", { name: "تصفية القطع" });
const opener = (page: Page) => page.getByRole("button", { name: /^تصفية/ });
const show = (page: Page, text: string) => drawer(page).getByRole("button", { name: text });
const chips = (page: Page) => page.getByRole("list", { name: "الاختيارات الحالية" });
const cards = (page: Page) => page.getByRole("main").getByRole("article");
const queryOf = (page: Page) => Object.fromEntries(new URL(page.url()).searchParams);

for (const [device, options] of [
  ["phone", devices["Pixel 7"]],
  ["desktop", devices["Desktop Chrome"]],
] as const) {
  test(`the drawer counts before it closes, and back undoes it, on a ${device}`, async ({
    browser,
  }) => {
    const context = await browser.newContext({ ...options, colorScheme: "light" });
    try {
      const page = await context.newPage();
      await page.goto(`${path}?sort=price_asc`);
      await opener(page).click();
      await expect(show(page, "عرض ٤ نتائج")).toBeVisible();

      await drawer(page).getByRole("button", { name: "اللون" }).click();
      await drawer(page)
        .getByRole("checkbox", { name: new RegExp(colors[0].nameAr) })
        .check();
      await expect(show(page, "عرض نتيجتين")).toBeVisible();
      await drawer(page).getByRole("button", { name: "المقاس" }).click();
      await drawer(page).getByRole("button", { name: /^M/ }).click();
      await expect(show(page, "عرض نتيجة واحدة")).toBeVisible();
      // Nothing behind it has changed yet.
      expect(queryOf(page)).toEqual({ sort: "price_asc" });

      await show(page, "عرض نتيجة واحدة").click();
      await expect(drawer(page)).toBeHidden();
      await expect(cards(page)).toHaveCount(1);
      expect(queryOf(page)).toEqual({ sort: "price_asc", sizes: "M", colors: colors[0].slug });
      await expect(chips(page).getByRole("listitem")).toHaveText(["M", colors[0].nameAr]);
      await expect(opener(page)).toBeFocused();
      await expect(opener(page)).toHaveAccessibleName("تصفية، اختياران");

      await chips(page).getByRole("button", { name: "إزالة M" }).click();
      await expect(cards(page)).toHaveCount(2);
      await expect(opener(page)).toBeFocused();
      await page.goBack();
      await expect(cards(page)).toHaveCount(1);
      await page.goBack();
      await expect(cards(page)).toHaveCount(4);
      await expect(chips(page)).toBeHidden();
    } finally {
      await context.close();
    }
  });
}

test("closing the drawer changes nothing and gives the focus back", async ({ page }) => {
  await page.goto(path);
  await opener(page).click();
  await drawer(page)
    .getByRole("checkbox", { name: /تخفيضات/ })
    .check();
  await expect(show(page, "عرض نتيجة واحدة")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(drawer(page)).toBeHidden();
  await expect(opener(page)).toBeFocused();
  expect(queryOf(page)).toEqual({});
  await expect(cards(page)).toHaveCount(4);
});

test("a shared address brings the same chips and results, drawn by the server", async ({
  browser,
}) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  try {
    const page = await context.newPage();
    await page.goto(`${path}?colors=${colors[1].slug}&minPrice=1600&unknown=1&sizes=!!`);
    await expect(cards(page)).toHaveCount(1);
    await expect(cards(page)).toContainText("فستان رابع");
    await expect(chips(page).getByRole("listitem")).toHaveCount(2);
    await expect(chips(page)).toContainText(colors[1].nameAr);
    await expect(chips(page)).toContainText("١٬٦٠٠");
    await expect(page.locator("meta[name=robots]")).toHaveAttribute("content", /noindex/);
    await expect(page.locator("link[rel=canonical]")).toHaveAttribute(
      "href",
      new RegExp(`${new URL(path).pathname}$`),
    );
  } finally {
    await context.close();
  }
});

test("the price runs from right to left, by keyboard and by pointer", async ({ page }) => {
  await page.goto(path);
  await opener(page).click();
  const low = drawer(page).getByRole("slider", { name: "من" });
  const high = drawer(page).getByRole("slider", { name: "إلى" });
  await expect(low).toHaveValue("500");
  await expect(high).toHaveValue("2000");
  await expect(low).toHaveAttribute("aria-valuetext", /٥٠٠/);

  // Towards the left is towards more.
  await low.focus();
  await page.keyboard.press("ArrowLeft");
  await expect(low).toHaveValue("501");
  await expect(show(page, "عرض ٣ نتائج")).toBeVisible();
  await page.keyboard.press("ArrowRight");
  await expect(low).toHaveValue("500");

  // The highest price starts at the left end; its thumb is pulled to the middle.
  const track = await high.boundingBox();
  if (!track) throw new Error("The price range is missing");
  const y = track.y + track.height / 2;
  await page.mouse.move(track.x + 12, y);
  await page.mouse.down();
  await page.mouse.move(track.x + track.width / 2, y, { steps: 5 });
  await page.mouse.up();
  const price = Number(await high.inputValue());
  expect(price).toBeGreaterThan(1150);
  expect(price).toBeLessThan(1350);
  await expect(low).toHaveValue("500");
  await expect(show(page, "عرض نتيجتين")).toBeVisible();
  await show(page, "عرض نتيجتين").click();
  await expect(cards(page)).toHaveCount(2);
  expect(queryOf(page)).toEqual({ maxPrice: String(price) });
});

test("an empty result keeps its chips and offers to clear them", async ({ page }) => {
  await page.goto(`${path}?colors=${colors[0].slug}&minPrice=1900`);
  await expect(cards(page)).toHaveCount(0);
  await expect(chips(page).getByRole("listitem")).toHaveCount(2);
  await chips(page)
    .getByRole("button", { name: `إزالة ${colors[0].nameAr}` })
    .click();
  await expect(cards(page)).toHaveCount(1);
  await page.getByRole("button", { name: "مسح الكل" }).click();
  await expect(cards(page)).toHaveCount(4);
  expect(queryOf(page)).toEqual({});
});

test("the filters work together with a search", async ({ page }) => {
  await page.goto(`${storefront}/ar/search?${new URLSearchParams({ q: "فستان تالت" })}`);
  await expect(cards(page).first()).toContainText("فستان تالت");
  await opener(page).click();
  await drawer(page).getByRole("button", { name: "المقاس" }).click();
  await drawer(page).getByRole("button", { name: /^M/ }).click();
  await drawer(page).getByRole("button", { name: /^عرض/ }).click();
  await expect(chips(page).getByRole("listitem")).toHaveText(["M"]);
  expect(queryOf(page)).toEqual({ q: "فستان تالت", sizes: "M" });
  await expect(cards(page).first()).toContainText("فستان تالت");
});
