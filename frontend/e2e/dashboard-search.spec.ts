import { expect, type Page, test } from "@playwright/test";
import { api, makeCategory, makeProduct, read } from "./support/catalog";
import { dashboardUrl, signIn } from "./support/dashboard";
import { inStore } from "./support/storefront";

const storefront = process.env.HOME_STOREFRONT_URL ?? "http://localhost:3000";
/** Two made-up words per run: one is in the shop, the other is what shoppers call it. */
const madeUp = (letters: string) =>
  [...String(Date.now()).slice(-7)].map((digit) => letters[Number(digit)]).join("");
const ours = madeUp("تجحدرسصطخش");
const theirs = madeUp("كلمنهبعغفق");
const english = `Run ${Date.now().toString(36)}`;
const pieceName = `فستان ${ours}`;
const LOG = "/api/v1/search/log";

interface PopularText {
  textAr: string;
  textEn: string;
}

let categoryId = 0;
let productId = 0;
let popularBefore: PopularText[] = [];

test.describe.configure({ mode: "serial" });
test.use({ baseURL: dashboardUrl });

test.beforeAll(async ({ browser }) => {
  const page = await browser.newPage({ baseURL: dashboardUrl });
  await signIn(page);
  categoryId = await makeCategory(page, "قطع للمرادفات", `Synonym pieces ${english}`, false);
  productId = await makeProduct(
    page,
    categoryId,
    { ar: pieceName, en: `Synonym piece ${english}` },
    { stock: 8, picture: true, publish: true, price: 900 },
  );
  popularBefore = await read<PopularText[]>(page, "/popular-searches");
  expect((await api(page, "PUT", "/popular-searches", { items: [] })).ok()).toBe(true);
  await page.close();
});

test.afterAll(async ({ browser }) => {
  const page = await browser.newPage({ baseURL: dashboardUrl });
  await signIn(page);
  const items = popularBefore.map(({ textAr, textEn }) => ({ textAr, textEn }));
  expect((await api(page, "PUT", "/popular-searches", { items })).ok()).toBe(true);
  const groups = await read<{ id: number; words: string[] }[]>(page, "/search-synonyms");
  for (const { id, words } of groups) {
    if (words.includes(theirs)) await api(page, "DELETE", `/search-synonyms/${id}`);
  }
  expect((await api(page, "DELETE", `/products/${productId}`)).ok()).toBe(true);
  expect((await api(page, "DELETE", `/categories/${categoryId}`)).ok()).toBe(true);
  await page.close();
});

const results = (text: string) => `${storefront}/ar/search?${new URLSearchParams({ q: text })}`;
const piece = (page: Page) => page.getByRole("article").filter({ hasText: pieceName });
const table = (page: Page, name: string) => page.getByRole("table", { name });
const tab = (page: Page, name: string) =>
  page.getByRole("navigation", { name: "البحث في المتجر" }).getByRole("link", { name });

test("a search without results is reported, and a synonym makes it find the piece", async ({
  page,
}) => {
  const first = page.waitForResponse((response) => response.url().includes(LOG));
  await inStore(page, results(ours), () => expect(piece(page)).toBeVisible({ timeout: 2000 }));
  await first;

  // One note per visit: opening the page again, or sorting it, sends nothing more.
  const notes: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes(LOG)) notes.push(String(request.postDataJSON()?.q));
  });
  const noted = page.waitForResponse((response) => response.url().includes(LOG));
  await page.goto(results(theirs));
  await expect(page.getByText(`مفيش قطع باسم «${theirs}»`)).toBeVisible();
  expect((await noted).status()).toBe(204);
  await page.goto(`${results(theirs)}&sort=price-asc`);
  await expect(page.getByText(`مفيش قطع باسم «${theirs}»`)).toBeVisible();
  // Not "networkidle": on a second visit the cached prefetches of the home page never count as finished.
  await page.waitForTimeout(1000);
  expect(notes).toEqual([theirs]);
  // Other shoppers, so that earlier runs do not push the word out of the first 20.
  for (let n = 0; n < 4; n++) {
    const sent = await page.request.post(`${storefront}${LOG}?lang=ar`, { data: { q: theirs } });
    expect(sent.status()).toBe(204);
  }

  await signIn(page);
  await page.goto("/ar/insights/search");
  const row = table(page, "بحث بلا نتائج").getByRole("row").filter({ hasText: theirs });
  await expect(row).toContainText("٥");
  await row.getByRole("button", { name: /إضافة مرادف/ }).click();

  const form = page.getByRole("dialog", { name: "مجموعة جديدة" });
  await expect(form.getByRole("list", { name: "كلمات المجموعة" })).toContainText(theirs);
  await form.getByLabel("كلمة", { exact: true }).fill(ours);
  await form.getByRole("button", { name: "حفظ المجموعة" }).click();
  await expect(form).toBeHidden();
  await expect(page.getByRole("list", { name: "مجموعات المرادفات" })).toContainText(ours);

  await inStore(page, results(theirs), () => expect(piece(page)).toBeVisible({ timeout: 2000 }));
});

test("a text from the report becomes a popular search in the shop", async ({ page }) => {
  await signIn(page);
  await page.goto("/ar/insights/search");
  const row = table(page, "الأكثر بحثاً").getByRole("row").filter({ hasText: theirs });
  await row.getByRole("button", { name: /إضافة للشائعة/ }).click();
  await expect(tab(page, "عمليات البحث الشائعة")).toHaveAttribute("aria-current", "page");
  await expect(page.getByLabel("النص بالعربية")).toHaveValue(theirs);

  const save = page.getByRole("button", { name: "حفظ القائمة" });
  await save.click();
  await expect(page.getByText("اكتبي حرفين على الأقل.")).toBeVisible();
  await page.getByLabel("النص بالإنجليزية").fill(english);
  await save.click();
  await expect(page.getByText("حُفظت عمليات البحث الشائعة")).toBeVisible();

  // Narrow enough for the header's icon instead of its field.
  await page.setViewportSize({ width: 1024, height: 800 });
  for (const [locale, open, group, text] of [
    ["ar", "بحث", "عمليات بحث شائعة", theirs],
    ["en", "Search", "Popular searches", english],
  ] as const) {
    await page.goto(`${storefront}/${locale}`);
    await page.getByRole("banner").getByRole("link", { name: open }).click();
    const popular = page.getByRole("dialog").getByRole("group", { name: group });
    await expect(popular.getByRole("option")).toHaveText([text]);
    if (locale === "ar") {
      await popular.getByRole("option").click();
      await expect(page).toHaveURL(results(theirs));
      await expect(piece(page)).toBeVisible();
    }
  }
});
