import { crc32, deflateSync } from "node:zlib";
import { expect, type Page, test } from "@playwright/test";
import type { components } from "../packages/api-client/src/schema";
import { toast } from "./support/admins";
import { dashboardUrl, signIn } from "./support/dashboard";

type CategoryNode = components["schemas"]["CategoryNode"];
type ProductView = components["schemas"]["ProductView"];
type AdminSettings = components["schemas"]["AdminSettings"];
type Paged<T> = { items: T[]; total: number };
type Lookup = { id: number; isActive: boolean };

/** On the real API: search, filters, duplicate and bulk actions on the product list (US6). */
test.use({ baseURL: dashboardUrl });

const leftover = /^Listed (dress|veil|abaya|scarf|shelf) [0-9a-z]{8,}$/;

/** The API as the signed-in admin: a fresh access token from her refresh cookie. */
async function token(page: Page) {
  const renewal = await page.request.post("/api/v1/admin/auth/refresh", {
    headers: { Origin: dashboardUrl },
  });
  return ((await renewal.json()) as { accessToken: string }).accessToken;
}

async function api(
  page: Page,
  method: "GET" | "POST" | "PUT" | "DELETE",
  path: string,
  body?: object,
) {
  return page.request.fetch(`/api/v1/admin${path}`, {
    method,
    headers: { Authorization: `Bearer ${await token(page)}`, Origin: dashboardUrl },
    ...(body && { data: body }),
  });
}

async function read<T>(page: Page, path: string): Promise<T> {
  const answer = await api(page, "GET", path);
  expect(answer.ok(), `GET ${path}`).toBe(true);
  return (await answer.json()) as T;
}

/** A plain PNG of one colour. */
function png([r, g, b]: [number, number, number]) {
  const chunk = (type: string, data: Buffer) => {
    const head = Buffer.alloc(4);
    head.writeUInt32BE(data.length);
    const named = Buffer.concat([Buffer.from(type, "ascii"), data]);
    const check = Buffer.alloc(4);
    check.writeUInt32BE(crc32(named));
    return Buffer.concat([head, named, check]);
  };
  const [width, height] = [200, 250];
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.writeUInt8(8, 8); // 8 bits a channel
  header.writeUInt8(2, 9); // RGB
  const row = Buffer.alloc(1 + width * 3);
  for (let x = 0; x < width; x++) row.set([r, g, b], 1 + x * 3);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(Buffer.concat(Array.from({ length: height }, () => row)))),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

const nulls = (keys: string[]) => Object.fromEntries(keys.map((key) => [key, null]));

async function makeShelf(page: Page, run: string) {
  const made = await api(page, "POST", "/categories", {
    nameAr: `رف القائمة ${run}`,
    nameEn: `Listed shelf ${run}`,
    ...nulls([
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
    ]),
    showOnHome: false,
    homeProductsCount: 4,
    isActive: true,
  });
  expect(made.ok(), `make the shelf: ${await made.text()}`).toBe(true);
  return ((await made.json()) as { id: number }).id;
}

/**
 * A product with descriptions and one variant holding `stock` pieces; with `picture`, also an
 * image, and with `publish`, published.
 */
async function makeProduct(
  page: Page,
  categoryId: number,
  name: { ar: string; en: string },
  {
    stock,
    picture = false,
    publish = false,
  }: { stock: number; picture?: boolean; publish?: boolean },
) {
  const [type] = (await read<Lookup[]>(page, "/lookups/product-types")).filter((l) => l.isActive);
  const [age] = (await read<Lookup[]>(page, "/lookups/age-groups")).filter((l) => l.isActive);
  expect(type && age, "a product type and an age group").toBeTruthy();
  const made = await api(page, "POST", "/products", {
    ...nulls([
      "slug",
      "shortDescriptionAr",
      "shortDescriptionEn",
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
    ]),
    nameAr: name.ar,
    nameEn: name.en,
    descriptionHtmlAr: "<p>قماش ناعم وتفصيل مريح.</p>",
    descriptionHtmlEn: "<p>Soft fabric and an easy cut.</p>",
    categoryId,
    productTypeId: type?.id,
    ageGroupId: age?.id,
    price: 1250,
  });
  expect(made.ok(), `make ${name.en}: ${await made.text()}`).toBe(true);
  const { id } = (await made.json()) as { id: number };

  const { rowVersion } = await read<ProductView>(page, `/products/${id}`);
  const saved = await api(page, "PUT", `/products/${id}/variants`, {
    rowVersion,
    colorIds: [],
    sizeIds: [],
    rows: [{ colorId: null, sizeId: null, sku: null, stockQuantity: stock, isActive: true }],
  });
  expect(saved.ok(), `variants: ${await saved.text()}`).toBe(true);

  if (picture) {
    const uploaded = await page.request.post(`/api/v1/admin/products/${id}/images`, {
      headers: { Authorization: `Bearer ${await token(page)}`, Origin: dashboardUrl },
      multipart: {
        files: { name: "listed.png", mimeType: "image/png", buffer: png([180, 90, 130]) },
      },
    });
    expect(uploaded.ok(), `picture: ${await uploaded.text()}`).toBe(true);
  }
  if (publish) {
    const published = await api(page, "POST", `/products/${id}/publish`);
    expect(published.ok(), `publish: ${await published.text()}`).toBe(true);
  }
  return id;
}

/** Removes this test's products (copies included) and categories, and what earlier runs left. */
async function cleanUp(page: Page) {
  const found = await read<Paged<{ id: number; nameEn: null | string }>>(
    page,
    "/products?q=Listed&pageSize=100",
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
const rowOf = (page: Page, name: string) =>
  page.getByRole("table").getByRole("row").filter({ hasText: name });
/** The summary of a bulk change, which stays until she closes it. */
const result = (page: Page) => page.getByRole("status").filter({ hasText: /اتحدّث|لم يتغيّر/ });

test("finds a dress in Arabic however it is spelled, filters by low stock and duplicates it", async ({
  page,
}) => {
  const run = runId();
  await signIn(page);
  await cleanUp(page);
  const { shipping } = await read<AdminSettings>(page, "/settings");
  const threshold = shipping.lowStockThreshold;
  expect(threshold, "a low-stock threshold above zero").toBeGreaterThan(0);

  const shelf = await makeShelf(page, run);
  const dress = { ar: `فستان الأميرة ${run}`, en: `Listed dress ${run}` };
  const veil = { ar: `طرحة أميرة ${run}`, en: `Listed veil ${run}` };
  const abaya = { ar: `عباءة سهرة ${run}`, en: `Listed abaya ${run}` };
  const dressId = await makeProduct(page, shelf, dress, { stock: threshold - 1 });
  await makeProduct(page, shelf, veil, { stock: threshold + 5 });
  await makeProduct(page, shelf, abaya, { stock: threshold + 5 });

  // Typed without the hamza and with a plain ha for the taa marbuta.
  await page.goto("/ar/catalog/products");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("المنتجات");
  await page.getByRole("searchbox", { name: "بحث", exact: true }).fill(`اميره ${run}`);
  await expect(page).toHaveURL(/[?&]q=/);
  await expect(rowOf(page, dress.ar)).toBeVisible();
  await expect(rowOf(page, veil.ar)).toBeVisible();
  await expect(rowOf(page, abaya.ar)).toHaveCount(0);

  // Low stock, kept in the address with the search, so a reload shows the same list.
  await page
    .getByRole("group", { name: "الحالة والمخزون" })
    .getByRole("button", { name: /مخزون قليل/ })
    .click();
  await expect(page).toHaveURL(/[?&]stock=Low/);
  await expect(rowOf(page, veil.ar)).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("searchbox", { name: "بحث", exact: true })).toHaveValue(
    `اميره ${run}`,
  );
  const row = rowOf(page, dress.ar);
  await expect(row).toBeVisible();
  await expect(rowOf(page, veil.ar)).toHaveCount(0);

  // The copy is a draft with its own slug and SKU, no stock and no publish date.
  await row.getByRole("button", { name: `عمل نسخة ${dress.ar}` }).click();
  await expect(toast(page, `اتعملت نسخة من ${dress.ar} كمسودة.`).first()).toBeVisible();
  await expect(page).toHaveURL(/\/ar\/catalog\/products\/\d+\/edit/);
  const copyId = Number(/products\/(\d+)\/edit/.exec(page.url())?.[1]);
  expect(copyId).not.toBe(dressId);
  const [source, copy] = await Promise.all([
    read<ProductView>(page, `/products/${dressId}`),
    read<ProductView>(page, `/products/${copyId}`),
  ]);
  expect(copy).toMatchObject({ status: "Draft", nameAr: dress.ar, publishedAt: null });
  expect(copy.slug).not.toBe(source.slug);
  expect(copy.variants).toHaveLength(1);
  expect(copy.variants[0]?.stockQuantity).toBe(0);
  expect(copy.variants[0]?.sku).not.toBe(source.variants[0]?.sku);
});

test("deactivates three products in one go, then activates two and says why one was skipped", async ({
  page,
}) => {
  const run = runId();
  await signIn(page);
  await cleanUp(page);
  const shelf = await makeShelf(page, run);
  const names = ["فستان", "طرحة", "عباءة"].map((word, at) => ({
    ar: `${word} القائمة ${run}`,
    en: `Listed ${["dress", "veil", "abaya"][at]} ${run}`,
  }));
  const ids: number[] = [];
  for (const name of names) {
    ids.push(await makeProduct(page, shelf, name, { stock: 7, picture: true, publish: true }));
  }
  const scarf = { ar: `وشاح القائمة ${run}`, en: `Listed scarf ${run}` };
  const scarfId = await makeProduct(page, shelf, scarf, { stock: 4 });
  const before = await Promise.all(ids.map((id) => read<ProductView>(page, `/products/${id}`)));
  expect(before.map((product) => product.status)).toEqual(["Active", "Active", "Active"]);

  await page.goto(`/ar/catalog/products?q=${encodeURIComponent(`القائمة ${run}`)}`);
  await page.waitForLoadState("networkidle");
  for (const { ar } of names) await page.getByRole("checkbox", { name: `تحديد ${ar}` }).check();
  const bar = page.getByRole("region", { name: "إجراءات على المنتجات المحددة" });
  await expect(bar.getByRole("status")).toHaveText("٣ منتجات محددة");
  await bar.getByRole("button", { name: "إيقاف" }).click();
  await expect(result(page).filter({ hasText: "اتحدّثت ٣ منتجات." })).toBeVisible();
  await expect(bar).toBeHidden();

  // Archived, with the same address, stock and place in the category.
  const after = await Promise.all(ids.map((id) => read<ProductView>(page, `/products/${id}`)));
  after.forEach((product, at) => {
    const earlier = before[at];
    expect(product.status).toBe("Archived");
    expect(product.slug).toBe(earlier?.slug);
    expect(product.displayOrder).toBe(earlier?.displayOrder);
    expect(product.variants[0]?.stockQuantity).toBe(7);
  });
  for (const { ar } of names) await expect(rowOf(page, ar)).toContainText("مؤرشف");

  // One archived product comes back; the draft with no picture is skipped and says why.
  await page.getByRole("checkbox", { name: `تحديد ${names[0]?.ar}` }).check();
  await page.getByRole("checkbox", { name: `تحديد ${scarf.ar}` }).check();
  await bar.getByRole("button", { name: "تفعيل" }).click();
  const summary = result(page).filter({ hasText: "اتحدّث منتج واحد." });
  await expect(summary).toBeVisible();
  await expect(summary).toContainText("منتج واحد لم يتغيّر:");
  await expect(summary.getByRole("listitem")).toHaveText(`${scarf.ar}: ناقص: صورة واحدة على الأقل`);
  expect((await read<ProductView>(page, `/products/${ids[0]}`)).status).toBe("Active");
  expect((await read<ProductView>(page, `/products/${scarfId}`)).status).toBe("Draft");
});
