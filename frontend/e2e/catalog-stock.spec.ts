import { expect, type Page, test } from "@playwright/test";
import type { components } from "../packages/api-client/src/schema";
import { toast } from "./support/admins";
import { dashboardUrl, signIn } from "./support/dashboard";

type CategoryNode = components["schemas"]["CategoryNode"];
type ProductView = components["schemas"]["ProductView"];
type LowStockItem = components["schemas"]["LowStockItem"];
type Paged<T> = { items: T[]; total: number };
type Lookup = { id: number; isActive: boolean };

/** On the real API: stock adjusted with a reason, the history and the low-stock list (US5). */
test.use({ baseURL: dashboardUrl });

const leftover = /^Stocked (dress|shelf) [0-9a-z]{8,}$/;
const PAGE_SIZE = 24;

/** The API as the signed-in admin: a fresh access token from her refresh cookie. */
async function api(
  page: Page,
  method: "GET" | "POST" | "PUT" | "DELETE",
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

/** One draft with a single variant (no colour, no size) holding `stock` pieces. */
async function makeProduct(page: Page, run: string, stock: number) {
  const shelf = await api(page, "POST", "/categories", {
    nameAr: `رف المخزون ${run}`,
    nameEn: `Stocked shelf ${run}`,
    ...Object.fromEntries(
      [
        "slug",
        "parentId",
        "descriptionAr",
        "descriptionEn",
        "imageUrl",
        "bannerImageUrl",
        "seoTitleAr",
        "seoTitleEn",
        "seoDescriptionAr",
        "seoDescriptionEn",
      ].map((key) => [key, null]),
    ),
    showOnHome: false,
    homeProductsCount: 4,
    isActive: true,
  });
  expect(shelf.ok(), `make the shelf: ${await shelf.text()}`).toBe(true);
  const categoryId = ((await shelf.json()) as { id: number }).id;

  const [type] = (await read<Lookup[]>(page, "/lookups/product-types")).filter((l) => l.isActive);
  const [age] = (await read<Lookup[]>(page, "/lookups/age-groups")).filter((l) => l.isActive);
  expect(type && age, "a product type and an age group").toBeTruthy();
  const made = await api(page, "POST", "/products", {
    ...Object.fromEntries(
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
    ),
    nameAr: `فستان المخزون ${run}`,
    nameEn: `Stocked dress ${run}`,
    categoryId,
    productTypeId: type?.id,
    ageGroupId: age?.id,
    price: 1100,
  });
  expect(made.ok(), `make the dress: ${await made.text()}`).toBe(true);
  const { id } = (await made.json()) as { id: number };
  const { rowVersion } = await read<ProductView>(page, `/products/${id}`);
  const saved = await api(page, "PUT", `/products/${id}/variants`, {
    rowVersion,
    colorIds: [],
    sizeIds: [],
    rows: [{ colorId: null, sizeId: null, sku: null, stockQuantity: stock, isActive: true }],
  });
  expect(saved.ok(), `variants: ${await saved.text()}`).toBe(true);
  const [variant] = ((await saved.json()) as ProductView).variants;
  if (!variant) throw new Error("The product has no variant.");
  return { productId: id, variantId: variant.id };
}

/** Removes this test's products and categories, and any an interrupted earlier run left. */
async function cleanUp(page: Page) {
  const found = await read<Paged<{ id: number; nameEn: null | string }>>(
    page,
    "/products?q=Stocked&pageSize=100",
  );
  for (const product of found.items.filter((each) => leftover.test(each.nameEn ?? ""))) {
    const answer = await api(page, "DELETE", `/products/${product.id}`);
    expect(answer.ok(), `delete product ${product.id}`).toBe(true);
  }
  for (const node of (await read<CategoryNode[]>(page, "/categories")).filter((each) =>
    leftover.test(each.nameEn),
  )) {
    const answer = await api(page, "DELETE", `/categories/${node.id}`);
    expect(answer.ok(), `delete ${node.nameEn}`).toBe(true);
  }
}

test.afterEach(async ({ page }) => {
  await cleanUp(page);
});

const runId = () => `${Date.now().toString(36)}${test.info().repeatEachIndex}`;
const stockOf = async (page: Page, productId: number) =>
  (await read<ProductView>(page, `/products/${productId}`)).variants[0]?.stockQuantity;

async function openAdjust(
  page: Page,
  trigger = page.getByRole("button", { name: "تعديل المخزون" }),
) {
  await trigger.click();
  const dialog = page.getByRole("dialog", { name: "تعديل مخزون" });
  await expect(dialog).toBeVisible();
  return dialog;
}

test("restocks a variant, refuses to go below zero and records who did it", async ({ page }) => {
  const run = runId();
  await signIn(page);
  await cleanUp(page);
  const { fullName } = await read<{ fullName: string }>(page, "/auth/me");
  const { productId, variantId } = await makeProduct(page, run, 3);

  // From the product list's menu.
  await page.goto(`/ar/catalog/products?q=${encodeURIComponent(`فستان المخزون ${run}`)}`);
  // The list settles (counts, search) before the menu is opened.
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: `المزيد عن فستان المخزون ${run}` }).click();
  await page.getByRole("link", { name: "المخزون والحركة" }).click();
  await expect(page).toHaveURL(new RegExp(`/ar/catalog/products/${productId}/stock`));
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("سجل المخزون");
  const variants = page.getByRole("list", { name: "المتغيرات ومخزونها" });
  await expect(variants).toContainText("٣");

  // 3 + 10 for a restock = 13, with a line in the history.
  let dialog = await openAdjust(page);
  await dialog.getByLabel("الكمية").fill("10");
  await expect(dialog.getByText("١٣", { exact: true })).toBeVisible();
  await dialog.getByLabel("ملاحظة (اختيارية)").fill(`دفعة ${run}`);
  await dialog.getByRole("button", { name: "حفظ التعديل" }).click();
  await expect(dialog).toBeHidden();
  await expect(toast(page, "والمتاح الآن ١٣").first()).toBeVisible();
  await expect(variants).toContainText("١٣");
  const line = page
    .getByRole("table")
    .getByRole("row")
    .filter({ hasText: `دفعة ${run}` });
  await expect(line).toContainText("توريد جديد");
  await expect(line).toContainText(fullName);
  await expect(line).toContainText("+١٠");
  await expect(line).toContainText("١٣");
  expect(await stockOf(page, productId)).toBe(13);

  // Taking 20 from 13 is refused in the dialog...
  dialog = await openAdjust(page);
  await dialog.getByRole("radio", { name: "خصم" }).check();
  await dialog.getByLabel("الكمية").fill("20");
  await dialog.getByRole("button", { name: "حفظ التعديل" }).click();
  await expect(dialog.getByText("المتاح ١٣ فقط، ولا يمكن أن يقل المخزون عن صفر.")).toBeVisible();
  await dialog.getByRole("button", { name: "إلغاء" }).click();
  // ...and by the API itself.
  const refused = await api(page, "POST", `/variants/${variantId}/stock-adjust`, {
    change: -20,
    reason: "Damage",
    note: null,
  });
  expect(refused.status()).toBe(400);
  expect(((await refused.json()) as { code: string }).code).toBe("STOCK_NEGATIVE");
  expect(await stockOf(page, productId)).toBe(13);
});

test("lists an empty variant as low stock and restocks it from the list", async ({ page }) => {
  const run = runId();
  await signIn(page);
  await cleanUp(page);
  const { productId, variantId } = await makeProduct(page, run, 0);

  // The list is shared with every other product: find the page this one is on.
  let at = 0;
  for (let page_ = 1; !at; page_++) {
    const found = await read<Paged<LowStockItem>>(
      page,
      `/stock/low?page=${page_}&pageSize=${PAGE_SIZE}`,
    );
    if (found.items.some((item) => item.variantId === variantId)) at = page_;
    else if (page_ * PAGE_SIZE >= found.total) throw new Error("The variant is not in the list.");
  }

  await page.goto(`/ar/catalog/stock/low${at > 1 ? `?page=${at}` : ""}`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("المخزون القليل");
  const row = page.getByRole("row").filter({ hasText: `فستان المخزون ${run}` });
  await expect(row).toContainText("نفد");
  await expect(row.getByRole("link", { name: /السجل/ })).toHaveAttribute(
    "href",
    `/ar/catalog/products/${productId}/stock?variant=${variantId}`,
  );

  const dialog = await openAdjust(page, row.getByRole("button", { name: /تعديل المخزون/ }));
  await dialog.getByLabel("الكمية").fill("2");
  await dialog.getByRole("combobox", { name: "السبب" }).selectOption("Return");
  await dialog.getByRole("button", { name: "حفظ التعديل" }).click();
  await expect(dialog).toBeHidden();
  await expect(toast(page, "والمتاح الآن ٢").first()).toBeVisible();
  expect(await stockOf(page, productId)).toBe(2);

  // Whether it stays in the list depends on the shop's threshold; its history has the line.
  await page.goto(`/ar/catalog/products/${productId}/stock?variant=${variantId}`);
  await expect(page.getByRole("table").getByRole("row").nth(1)).toContainText("مرتجع");
});
