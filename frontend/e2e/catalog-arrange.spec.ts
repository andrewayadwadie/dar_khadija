import { expect, type Locator, type Page, test } from "@playwright/test";
import type { components } from "../packages/api-client/src/schema";
import { toast } from "./support/admins";
import { dashboardUrl, signIn } from "./support/dashboard";

type OrderedProduct = components["schemas"]["OrderedProduct"];
type CategoryNode = components["schemas"]["CategoryNode"];
type Lookup = { id: number; isActive: boolean };

/** On the real API: products ordered in their category and in the best sellers (US3). */
test.use({ baseURL: dashboardUrl });

const leftover = /^(Arranged abaya|Arranged bag|Arrange shelf) [0-9a-z]{8,}( \d)?$/;

/** The API as the signed-in admin: a fresh access token from her refresh cookie. */
async function api(
  page: Page,
  method: "GET" | "POST" | "PATCH" | "DELETE",
  path: string,
  body?: object,
) {
  const renewal = await page.request.post("/api/v1/admin/auth/refresh", {
    headers: { Origin: dashboardUrl },
  });
  const { accessToken } = (await renewal.json()) as { accessToken: string };
  return page.request.fetch(`/api/v1/admin${path}`, {
    method,
    headers: { Authorization: `Bearer ${accessToken}`, Origin: dashboardUrl },
    ...(body && { data: body }),
  });
}

async function read<T>(page: Page, path: string): Promise<T> {
  const answer = await api(page, "GET", path);
  expect(answer.ok(), `GET ${path}`).toBe(true);
  return (await answer.json()) as T;
}

async function makeCategory(page: Page, nameAr: string, nameEn: string) {
  const made = await api(page, "POST", "/categories", {
    nameAr,
    nameEn,
    slug: null,
    parentId: null,
    descriptionAr: null,
    descriptionEn: null,
    imageUrl: null,
    bannerImageUrl: null,
    showOnHome: true,
    homeProductsCount: 4,
    isActive: true,
    seoTitleAr: null,
    seoTitleEn: null,
    seoDescriptionAr: null,
    seoDescriptionEn: null,
  });
  expect(made.ok(), `make ${nameEn}: ${await made.text()}`).toBe(true);
  return ((await made.json()) as { id: number }).id;
}

/** A draft: the arrange screens show every product of the category, drafts included. */
async function makeProduct(page: Page, nameAr: string, nameEn: string, categoryId: number) {
  const [type] = (await read<Lookup[]>(page, "/lookups/product-types")).filter((l) => l.isActive);
  const [age] = (await read<Lookup[]>(page, "/lookups/age-groups")).filter((l) => l.isActive);
  expect(type && age, "a product type and an age group").toBeTruthy();
  const none = Object.fromEntries(
    [
      "slug",
      "shortDescriptionAr",
      "shortDescriptionEn",
      "descriptionHtmlAr",
      "descriptionHtmlEn",
      "materialId",
      "fitId",
      "seasonId",
      "compareAtPrice",
      "costPrice",
      "newUntil",
      "careAr",
      "careEn",
      "modelInfoAr",
      "modelInfoEn",
      "videoUrl",
      "weightGrams",
      "searchKeywordsAr",
      "searchKeywordsEn",
      "seoTitleAr",
      "seoTitleEn",
      "seoDescriptionAr",
      "seoDescriptionEn",
      "tagIds",
      "occasionIds",
      "rowVersion",
    ].map((key) => [key, null]),
  );
  const made = await api(page, "POST", "/products", {
    ...none,
    nameAr,
    nameEn,
    categoryId,
    productTypeId: type?.id,
    ageGroupId: age?.id,
    price: 990,
  });
  expect(made.ok(), `make ${nameEn}: ${await made.text()}`).toBe(true);
  return ((await made.json()) as { id: number }).id;
}

/** Removes this test's products and categories, and any an interrupted earlier run left. */
async function cleanUp(page: Page) {
  const found = await read<{ items: { id: number; nameEn: null | string }[] }>(
    page,
    "/products?q=Arranged&pageSize=100",
  );
  for (const product of found.items.filter((each) => leftover.test(each.nameEn ?? ""))) {
    const answer = await api(page, "DELETE", `/products/${product.id}`);
    expect(answer.ok(), `delete product ${product.id}`).toBe(true);
  }
  const tree = await read<CategoryNode[]>(page, "/categories");
  for (const node of tree.filter((each) => leftover.test(each.nameEn))) {
    const answer = await api(page, "DELETE", `/categories/${node.id}`);
    expect(answer.ok(), `delete ${node.nameEn}`).toBe(true);
  }
}

test.afterEach(async ({ page }) => {
  await cleanUp(page);
});

/** Saves the order and waits for the bar to go: an earlier save's toast may still be showing. */
async function saveOrder(page: Page) {
  const save = page.getByRole("button", { name: "حفظ الترتيب" });
  await save.click();
  await expect(save).toBeHidden();
  await expect(toast(page, "حُفظ الترتيب").first()).toBeVisible();
}

const runId = () => `${Date.now().toString(36)}${test.info().repeatEachIndex}`;
const cards = (grid: Locator) =>
  grid.getByRole("listitem").filter({ has: grid.page().locator(".line-clamp-2") });
const namesIn = (grid: Locator) => cards(grid).locator(".line-clamp-2").allTextContents();
const orderOf = async (page: Page, path: string) =>
  (await read<OrderedProduct[]>(page, path)).map(({ id }) => id);

test("moves a product to the top of its category by mouse and by keyboard", async ({ page }) => {
  // Three columns (the small breakpoint is 480 px), and every card on the screen for the mouse.
  await page.setViewportSize({ width: 600, height: 2200 });
  const run = runId();
  await signIn(page);
  await cleanUp(page);
  const shelf = await makeCategory(page, `رف الترتيب ${run}`, `Arrange shelf ${run}`);
  const ids: number[] = [];
  for (const at of [1, 2, 3, 4, 5, 6]) {
    ids.push(await makeProduct(page, `عباية مرتبة ${at}`, `Arranged abaya ${run} ${at}`, shelf));
  }
  const path = `/categories/${shelf}/products/order`;
  // A new product goes last in its category.
  expect(await orderOf(page, path)).toEqual(ids);

  // From the categories screen.
  await page.goto("/ar/catalog/categories");
  await page
    .getByRole("listitem")
    .filter({ hasText: `رف الترتيب ${run}` })
    .getByRole("link", { name: "ترتيب المنتجات" })
    .click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    `ترتيب منتجات: رف الترتيب ${run}`,
  );
  const grid = page.getByRole("list", { name: `منتجات رف الترتيب ${run}` });
  await expect(cards(grid)).toHaveCount(6);
  await expect(page.getByText("حد صف الصفحة الرئيسية: أول ٤")).toBeVisible();

  // By mouse: the last card onto the first.
  const from = await grid.getByRole("button", { name: "تغيير مكان عباية مرتبة 6" }).boundingBox();
  const to = await cards(grid).first().boundingBox();
  if (!from || !to) throw new Error("The cards are not drawn.");
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(from.x + 10, from.y + 10, { steps: 4 });
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 12 });
  await page.mouse.up();
  await expect
    .poll(() => namesIn(grid))
    .toEqual([
      "عباية مرتبة 6",
      "عباية مرتبة 1",
      "عباية مرتبة 2",
      "عباية مرتبة 3",
      "عباية مرتبة 4",
      "عباية مرتبة 5",
    ]);
  // A click right after a drop does nothing: dnd-kit takes it for the end of the drag.
  await page.waitForTimeout(100);
  await saveOrder(page);
  expect(await orderOf(page, path)).toEqual([ids[5], ...ids.slice(0, 5)]);

  // By keyboard: pick up the first card, one row down (three places on), drop.
  await grid.getByRole("button", { name: "تغيير مكان عباية مرتبة 6" }).focus();
  await page.keyboard.press("Space");
  const banner = page.getByText(/عباية مرتبة 6 مرفوع/);
  await expect(banner).toContainText("الموضع ١ من ٦");
  // dnd-kit listens for the next key only a moment after the last one.
  await page.waitForTimeout(100);
  await page.keyboard.press("ArrowDown");
  await expect(banner).toContainText("الموضع ٤ من ٦");
  await page.waitForTimeout(100);
  await page.keyboard.press("Space");
  await expect.poll(async () => (await namesIn(grid)).indexOf("عباية مرتبة 6")).toBe(3);

  // And the button that sends a card to the top, with the keyboard too.
  await grid.getByRole("button", { name: "نقل عباية مرتبة 3 إلى الأول" }).focus();
  await page.keyboard.press("Enter");
  await expect(grid.getByRole("button", { name: "تغيير مكان عباية مرتبة 3" })).toBeFocused();
  await saveOrder(page);

  const saved = await orderOf(page, path);
  expect(saved[0]).toBe(ids[2]);
  expect(saved.indexOf(ids[5] as number)).toBe(3);
  expect(new Set(saved)).toEqual(new Set(ids));
});

test("best sellers from two categories are ordered together, and one is taken out", async ({
  page,
}) => {
  const run = runId();
  await signIn(page);
  await cleanUp(page);
  const abayas = await makeCategory(page, `رف عبايات ${run}`, `Arrange shelf ${run} 1`);
  const bags = await makeCategory(page, `رف حقائب ${run}`, `Arrange shelf ${run} 2`);
  const abaya = await makeProduct(
    page,
    `عباية الأكثر مبيعاً ${run}`,
    `Arranged abaya ${run}`,
    abayas,
  );
  const bag = await makeProduct(page, `حقيبة الأكثر مبيعاً ${run}`, `Arranged bag ${run}`, bags);

  // Flagged in the product editor: each goes last.
  for (const id of [abaya, bag]) {
    await page.goto(`/ar/catalog/products/${id}/edit`);
    await page.getByLabel("من الأكثر مبيعاً").check();
    await page.getByRole("button", { name: "حفظ كمسودة" }).click();
    await expect(toast(page, "حُفظت المسودة.")).toBeVisible();
  }
  const before = await orderOf(page, "/best-sellers/order");
  expect(before.slice(-2)).toEqual([abaya, bag]);

  await page.goto("/ar/catalog/best-sellers");
  const grid = page.getByRole("list", { name: "الأكثر مبيعاً" });
  const bagCard = cards(grid).filter({ hasText: `حقيبة الأكثر مبيعاً ${run}` });
  await expect(bagCard).toContainText(`رف حقائب ${run}`);
  await expect(cards(grid).filter({ hasText: `عباية الأكثر مبيعاً ${run}` })).toContainText(
    `رف عبايات ${run}`,
  );

  await bagCard.getByRole("button", { name: `نقل حقيبة الأكثر مبيعاً ${run} إلى الأول` }).click();
  await saveOrder(page);
  const ordered = await orderOf(page, "/best-sellers/order");
  expect(ordered[0]).toBe(bag);
  expect(ordered.at(-1)).toBe(abaya);

  // The × takes the flag off only: the product stays, in its category.
  await page
    .getByRole("button", { name: `إزالة عباية الأكثر مبيعاً ${run} من الأكثر مبيعاً` })
    .click();
  await expect(toast(page, `لم يعد عباية الأكثر مبيعاً ${run} من الأكثر مبيعاً`)).toBeVisible();
  await expect(cards(grid).filter({ hasText: `عباية الأكثر مبيعاً ${run}` })).toHaveCount(0);
  expect(await orderOf(page, "/best-sellers/order")).not.toContain(abaya);
  expect(await orderOf(page, `/categories/${abayas}/products/order`)).toEqual([abaya]);
});
