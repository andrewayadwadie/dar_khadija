import { devices, expect, type Page, test } from "@playwright/test";
import { api, makeCategory, makeProduct } from "./support/catalog";
import { dashboardUrl, signIn } from "./support/dashboard";
import { inStore } from "./support/storefront";

const storefront = process.env.HOME_STOREFRONT_URL ?? "http://localhost:3000";
/** A made-up word per run, so that what an interrupted run left behind is never found. */
const word = [...String(Date.now()).slice(-7)].map((digit) => "تجحدرسصطخش"[Number(digit)]).join("");
/** The same word with one letter wrong. */
const typo = `${word.slice(0, 3)}ز${word.slice(4)}`;
const names = [`فستان ${word} طويل`, `فستان ${word} قصير`, `عباية ${word}`];
const products: number[] = [];
let categoryId = 0;
/** The tag she follows, and one whose slug and name only look like it. */
const tag = { slug: "", name: `سهرات ${word}` };
const tagIds: number[] = [];

// One shelf for the whole file instead of one per test.
test.describe.configure({ mode: "default" });
test.use({ baseURL: dashboardUrl });

test.beforeAll(async ({ browser }) => {
  const page = await browser.newPage({ baseURL: dashboardUrl });
  await signIn(page);
  const run = Date.now().toString(36);
  categoryId = await makeCategory(page, "قطع للبحث", `Searched pieces ${run}`, false);
  tag.slug = `evening-dresses-${run}`;
  for (const [slug, nameAr] of [
    [tag.slug, tag.name],
    [`${tag.slug}-long`, `${tag.name} طويلة`],
  ]) {
    const made = await api(page, "POST", "/lookups/tags", tagBody(slug, nameAr));
    expect(made.ok(), await made.text()).toBe(true);
    tagIds.push(((await made.json()) as { id: number }).id);
  }
  for (const [index, ar] of names.entries()) {
    products.push(
      await makeProduct(
        page,
        categoryId,
        { ar, en: `Searched piece ${run} ${index}` },
        {
          stock: 8,
          picture: true,
          publish: true,
          price: 900 + index * 100,
          // The first piece has the tag and the second the similar one; the third has none.
          details: { tagIds: tagIds.slice(index, index + 1) },
        },
      ),
    );
  }
  await page.close();
});

test.afterAll(async ({ browser }) => {
  const page = await browser.newPage({ baseURL: dashboardUrl });
  await signIn(page);
  for (const id of products.splice(0))
    expect((await api(page, "DELETE", `/products/${id}`)).ok()).toBe(true);
  expect((await api(page, "DELETE", `/categories/${categoryId}`)).ok()).toBe(true);
  // A deleted piece still counts as using its tag, so the tags can only be turned off.
  for (const [index, id] of tagIds.splice(0).entries()) {
    const body = tagBody(`${tag.slug}${index ? "-long" : ""}`, tag.name, false);
    expect((await api(page, "PUT", `/lookups/tags/${id}`, body)).ok()).toBe(true);
  }
  await page.close();
});

function tagBody(slug: string | undefined, nameAr: string | undefined, isActive = true) {
  const unused = { hex: null, minAge: null, maxAge: null, code: null, group: null };
  return { nameAr, nameEn: `Evening ${slug}`, slug, isActive, ...unused };
}

const overlay = (page: Page) => page.getByRole("dialog", { name: "البحث في المتجر" });
const field = (page: Page) => overlay(page).getByRole("combobox");
const results = (text: string) => `${storefront}/ar/search?${new URLSearchParams({ q: text })}`;

test("the menu opens search over a phone's whole screen", async ({ browser }) => {
  const context = await browser.newContext({ ...devices["Pixel 7"], colorScheme: "light" });
  try {
    const page = await context.newPage();
    await page.goto(`${storefront}/ar`);
    const menu = page.getByRole("banner").getByRole("button", { name: "القائمة" });
    await menu.click();
    await page.getByRole("dialog").getByRole("link", { name: "بحث", exact: true }).click();
    await expect(field(page)).toBeFocused({ timeout: 5000 });
    await expect(page.getByRole("dialog")).toHaveCount(1);
    const viewport = page.viewportSize();
    await expect
      .poll(async () => overlay(page).boundingBox())
      .toEqual({ x: 0, y: 0, width: viewport?.width, height: viewport?.height });
    // Somewhere to start, before she types.
    await expect(overlay(page).getByRole("option").first()).toBeVisible();

    await page.keyboard.press("Escape");
    await expect(overlay(page)).toBeHidden();
    await expect(menu).toBeFocused();
    expect(new URL(page.url()).pathname).toBe("/ar");
  } finally {
    await context.close();
  }
});

test("the icon opens search, and Escape gives the focus back", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 800 });
  await page.goto(`${storefront}/ar`);
  const icon = page.getByRole("banner").getByRole("link", { name: "بحث" });
  await icon.click();
  await expect(field(page)).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(overlay(page)).toBeHidden();
  await expect(icon).toBeFocused();
  expect(new URL(page.url()).pathname).toBe("/ar");
});

test("/ opens search, fast typing asks once or twice, and the keyboard opens a product", async ({
  page,
}) => {
  await inStore(page, results(word), () =>
    expect(page.getByRole("article")).toHaveCount(3, { timeout: 2000 }),
  );
  await page.goto(`${storefront}/ar`);
  await page.waitForLoadState("networkidle");
  const asked: string[] = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    const q = url.searchParams.get("q");
    if (url.pathname.endsWith("/search/suggest") && q) asked.push(q);
  });

  await page.keyboard.press("/");
  await expect(field(page)).toBeFocused();
  await expect(field(page)).toHaveValue("");
  // Its panel hangs under the header, whose logo stays in sight.
  const header = await page.getByRole("banner").boundingBox();
  await expect
    .poll(async () => Math.round((await overlay(page).boundingBox())?.y ?? 0))
    .toBe(Math.round((header?.y ?? 0) + (header?.height ?? 0)));

  await field(page).pressSequentially(`فستان ${word}`, { delay: 60 });
  const rows = overlay(page).getByRole("group", { name: "القطع" }).getByRole("option");
  await expect(rows).toHaveCount(2);
  expect(asked.length).toBeLessThanOrEqual(2);
  expect(asked.at(-1)).toBe(`فستان ${word}`);

  await page.keyboard.press("ArrowDown");
  await expect(rows.first()).toHaveAttribute("aria-selected", "true");
  await expect(field(page)).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/ar\/p\//);
  await expect(overlay(page)).toBeHidden();
});

test("Enter in the field opens the results, which keep the text", async ({ page }) => {
  await page.goto(`${storefront}/ar`);
  await page.getByRole("searchbox").click();
  await field(page).fill(`عباية ${word}`);
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(results(`عباية ${word}`));
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    `نتائج البحث عن «عباية ${word}»`,
  );
  await expect(page.getByRole("article").first()).toContainText(`عباية ${word}`);
  await expect(page.locator("meta[name=robots]")).toHaveAttribute("content", /noindex/);
});

test("a typo offers the right word, in the overlay and on the results page", async ({ page }) => {
  await page.goto(`${storefront}/ar`);
  await page.getByRole("searchbox").click();
  await field(page).fill(typo);
  await expect(overlay(page).getByText("هل تقصدين")).toBeVisible();
  await overlay(page).getByRole("button", { name: word }).click();
  await expect(field(page)).toHaveValue(word);
  await expect(overlay(page).getByText("هل تقصدين")).toBeHidden();

  await page.goto(results(typo));
  await expect(page.getByRole("article")).toHaveCount(3);
  await page.getByRole("main").getByRole("link", { name: word, exact: true }).click();
  await expect(page).toHaveURL(results(word));
});

test("a tag on a piece opens the pieces with exactly that tag", async ({ page }) => {
  // The text finds the similar tag's piece too: its name has the same words.
  await inStore(page, results(tag.name), () =>
    expect(page.getByRole("article")).toHaveCount(2, { timeout: 2000 }),
  );

  await page.getByRole("article").filter({ hasText: "طويل" }).getByRole("link").first().click();
  await expect(page).toHaveURL(/\/ar\/p\//);
  await page
    .getByRole("list", { name: "وسوم المنتج" })
    .getByRole("link", { name: `#${tag.name.replace(/ /g, "_")}`, exact: true })
    .click();

  await expect(page).toHaveURL(`${storefront}/ar/search?tag=${tag.slug}`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(tag.name);
  await expect(page).toHaveTitle(new RegExp(tag.name));
  await expect(page.getByRole("article")).toHaveCount(1);
  await expect(page.getByRole("article")).toContainText(names[0] ?? "");

  // The drawer counts inside the tag.
  await page.getByRole("button", { name: "تصفية" }).click();
  await expect(page.getByRole("dialog").getByRole("button", { name: /عرض/ })).toContainText(
    "واحدة",
  );
});

test("nothing found is calm and leads to the categories", async ({ page }) => {
  await page.goto(results("كرسي خشب"));
  await expect(page.getByRole("heading", { name: "مفيش قطع باسم «كرسي خشب»" })).toBeVisible();
  const browse = page.getByRole("navigation", { name: "أقسام تبدئي منها" });
  await expect(browse.getByRole("link").first()).toHaveAttribute("href", /^\/ar\/c\//);
});

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("the header's form and link still search", async ({ page }) => {
    await page.goto(`${storefront}/ar`);
    await expect(page.getByRole("banner").getByRole("link", { name: "بحث" })).toHaveCount(0);
    await page.getByRole("searchbox").fill(`عباية ${word}`);
    await page.getByRole("searchbox").press("Enter");
    await expect(page).toHaveURL(/\/ar\/search\?q=/);
    await expect(page.getByRole("article").first()).toContainText(`عباية ${word}`);
  });
});

test("the header's Sale link lists what is on sale", async ({ page }) => {
  await page.goto(`${storefront}/ar/search?onSale=true`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("كل القطع");
  await expect(page.getByRole("button", { name: "تخفيضات" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(page.getByRole("article").filter({ hasText: word })).toHaveCount(0);
});
