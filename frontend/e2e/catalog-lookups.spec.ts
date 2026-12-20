import { expect, type Page, test } from "@playwright/test";
import type { components } from "../packages/api-client/src/schema";
import { toast } from "./support/admins";
import { dashboardUrl, signIn } from "./support/dashboard";

type Lookup = components["schemas"]["LookupView"];
type SizeGuide = components["schemas"]["SizeGuideView"];
type CategoryNode = components["schemas"]["CategoryNode"];

/** On the real API: the lists the product editor picks from, and the size guides (US4). */
test.use({ baseURL: dashboardUrl });

const colourLeft = /^Lookup colour [0-9a-z]{8,}$/;
/** Size codes are ten characters at most, stored in capitals. */
const sizeLeft = /^Z[0-9A-Z]{7}[AB]$/;
const productLeft = /^Lookup dress [0-9a-z]{8,}$/;
const shelfLeft = /^Lookup shelf [0-9a-z]{8,}$/;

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

async function remove(page: Page, path: string) {
  const answer = await api(page, "DELETE", path);
  expect(answer.ok(), `DELETE ${path}: ${await answer.text()}`).toBe(true);
}

/** Removes what these tests made, and anything an interrupted earlier run left. */
async function cleanUp(page: Page) {
  const found = await read<{ items: { id: number; nameEn: null | string }[] }>(
    page,
    "/products?q=Lookup&pageSize=100",
  );
  for (const product of found.items.filter((each) => productLeft.test(each.nameEn ?? ""))) {
    // A deleted product keeps its variants (orders point to them): empty the matrix first.
    const { rowVersion } = await read<{ rowVersion: string }>(page, `/products/${product.id}`);
    const emptied = await api(page, "PUT", `/products/${product.id}/variants`, {
      rowVersion,
      colorIds: [],
      sizeIds: [],
      rows: [{ colorId: null, sizeId: null, sku: null, stockQuantity: 0, isActive: true }],
    });
    expect(emptied.ok(), `empty ${product.id}: ${await emptied.text()}`).toBe(true);
    await remove(page, `/products/${product.id}`);
  }
  for (const colour of await read<Lookup[]>(page, "/lookups/colors")) {
    if (!colourLeft.test(colour.nameEn ?? "")) continue;
    const answer = await api(page, "DELETE", `/lookups/colors/${colour.id}`);
    // 409: a product deleted before its matrix was emptied still holds it; it stays off.
    expect(answer.ok() || answer.status() === 409, `delete colour ${colour.id}`).toBe(true);
  }
  for (const size of await read<Lookup[]>(page, "/lookups/sizes")) {
    if (sizeLeft.test(size.code ?? "")) await remove(page, `/lookups/sizes/${size.id}`);
  }
  const shelves = (await read<CategoryNode[]>(page, "/categories")).filter((node) =>
    shelfLeft.test(node.nameEn),
  );
  const guides = await read<SizeGuide[]>(page, "/size-guides");
  for (const shelf of shelves) {
    for (const guide of guides.filter((each) => each.categoryId === shelf.id)) {
      await remove(page, `/size-guides/${guide.id}`);
    }
    await remove(page, `/categories/${shelf.id}`);
  }
}

test.afterEach(async ({ page }) => {
  await cleanUp(page);
});

const runId = () => `${Date.now().toString(36)}${test.info().repeatEachIndex}`;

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
    showOnHome: false,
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

async function makeSize(page: Page, code: string) {
  const made = await api(page, "POST", "/lookups/sizes", {
    nameAr: null,
    nameEn: null,
    slug: null,
    isActive: true,
    hex: null,
    minAge: null,
    maxAge: null,
    code,
    group: "Shoes",
  });
  expect(made.ok(), `make ${code}: ${await made.text()}`).toBe(true);
  return ((await made.json()) as Lookup).id;
}

/** A draft dress with one variant in the colour, with no stock so that it leaves no history. */
async function dressIn(page: Page, run: string, colorId: number, categoryId: number) {
  const [type] = (await read<Lookup[]>(page, "/lookups/product-types")).filter((l) => l.isActive);
  const [age] = (await read<Lookup[]>(page, "/lookups/age-groups")).filter((l) => l.isActive);
  const [size] = (await read<Lookup[]>(page, "/lookups/sizes")).filter((l) => l.isActive);
  expect(type && age && size, "a product type, an age group and a size").toBeTruthy();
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
    nameAr: `فستان الألوان ${run}`,
    nameEn: `Lookup dress ${run}`,
    categoryId,
    productTypeId: type?.id,
    ageGroupId: age?.id,
    price: 1200,
  });
  expect(made.ok(), `make the dress: ${await made.text()}`).toBe(true);
  const { id } = (await made.json()) as { id: number };
  const { rowVersion } = await read<{ rowVersion: string }>(page, `/products/${id}`);
  const saved = await api(page, "PUT", `/products/${id}/variants`, {
    rowVersion,
    colorIds: [colorId],
    sizeIds: [size?.id],
    rows: [{ colorId, sizeId: size?.id, sku: null, stockQuantity: 0, isActive: true }],
  });
  expect(saved.ok(), `variants: ${await saved.text()}`).toBe(true);
}

test("adds a colour, refuses to delete it once used, and deactivates it instead", async ({
  page,
}) => {
  const run = runId();
  const nameAr = `زيتوني ${run}`;
  await signIn(page);
  await cleanUp(page);

  await page.goto("/ar/catalog/lookups");
  await expect(page).toHaveURL(/\/ar\/catalog\/lookups\/product-types$/);
  await page
    .getByRole("navigation", { name: "القوائم" })
    .getByRole("link", { name: /الألوان/ })
    .click();
  await expect(page).toHaveURL(/\/catalog\/lookups\/colors$/);

  // Added in the drawer: names in both languages, a preset shade.
  await page.getByRole("button", { name: "لون جديد" }).click();
  const drawer = page.getByRole("dialog");
  await drawer.getByLabel("الاسم بالعربي").fill(nameAr);
  await drawer.getByRole("tab", { name: /English/ }).click();
  await drawer.getByLabel("الاسم بالإنجليزي").fill(`Lookup colour ${run}`);
  await drawer.getByLabel("كود اللون").fill("#5e6b4e");
  await drawer.getByRole("button", { name: "إضافة", exact: true }).click();
  await expect(toast(page, "أُضيف إلى القائمة")).toBeVisible();
  await expect(drawer).toBeHidden();

  const row = page.getByRole("listitem").filter({ hasText: nameAr });
  await expect(row).toContainText("#5E6B4E");
  await expect(row).toContainText("غير مستخدم");
  const colour = (await read<Lookup[]>(page, "/lookups/colors")).find((c) => c.nameAr === nameAr);
  expect(colour).toMatchObject({ hex: "#5E6B4E", isActive: true, slug: `lookup-colour-${run}` });
  if (!colour) throw new Error("The colour was not saved.");

  // Now a product uses it.
  const shelf = await makeCategory(page, `رف الخصائص ${run}`, `Lookup shelf ${run}`);
  await dressIn(page, run, colour.id, shelf);
  await page.reload();
  await expect(row).toContainText("في منتج واحد");

  // Delete is refused before anything is sent: deactivating is offered instead.
  await row.getByRole("button", { name: `حذف ${nameAr}` }).click();
  const warning = page.getByRole("alert").filter({ hasText: `لا يمكن حذف «${nameAr}»` });
  await expect(warning).toContainText("يستخدمه منتج واحد");
  await warning.getByRole("button", { name: "إيقاف اللون" }).click();
  await expect(toast(page, `أُوقف ${nameAr}`)).toBeVisible();
  await expect(warning).toBeHidden();
  await expect(row.getByRole("switch", { name: `${nameAr} مفعّل` })).not.toBeChecked();

  // The API refuses the delete too, and the colour stays on its product.
  const refused = await api(page, "DELETE", `/lookups/colors/${colour.id}`);
  expect(refused.status()).toBe(409);
  expect(await refused.json()).toMatchObject({ code: "LOOKUP_IN_USE", productCount: 1 });
  const after = (await read<Lookup[]>(page, "/lookups/colors")).find((c) => c.id === colour.id);
  expect(after).toMatchObject({ isActive: false, productCount: 1 });

  // The "inactive" chip shows it.
  await page.getByRole("group", { name: "الحالة" }).getByRole("button", { name: "موقوف" }).click();
  await expect(row).toBeVisible();
});

test("reorders the sizes of one group with the keyboard", async ({ page }) => {
  const run = runId();
  await signIn(page);
  await cleanUp(page);
  const code = (end: string) => `Z${run.slice(-7).toUpperCase()}${end}`;
  const first = await makeSize(page, code("A"));
  const second = await makeSize(page, code("B"));
  const shoes = async () =>
    (await read<Lookup[]>(page, "/lookups/sizes"))
      .filter((size) => size.group === "Shoes")
      .sort((a, b) => a.displayOrder - b.displayOrder)
      .map((size) => size.id);
  // A new size goes last in its group.
  expect((await shoes()).slice(-2)).toEqual([first, second]);

  await page.goto("/ar/catalog/lookups/sizes");
  const list = page.getByRole("list", { name: "أحذية" });
  await list.getByRole("button", { name: `تغيير مكان ${code("B")}` }).focus();
  await page.keyboard.press("Space");
  // dnd-kit listens for the next key only a moment after the last one.
  await page.waitForTimeout(100);
  await page.keyboard.press("ArrowUp");
  await page.waitForTimeout(100);
  await page.keyboard.press("Space");

  const save = page.getByRole("button", { name: "حفظ الترتيب" });
  await expect(async () => {
    if (await save.isVisible()) await save.click();
    await expect(toast(page, "حُفظ الترتيب")).toBeVisible({ timeout: 2_000 });
  }).toPass();
  await expect(save).toBeHidden();

  const saved = await shoes();
  expect(saved.slice(-2)).toEqual([second, first]);
  // The other groups keep theirs.
  await page.reload();
  await expect(
    page.getByRole("list", { name: "أحذية" }).getByRole("listitem").last(),
  ).toContainText(code("A"));
});

test("creates a size guide for a category", async ({ page }) => {
  const run = runId();
  await signIn(page);
  await cleanUp(page);
  const shelfAr = `رف الخصائص ${run}`;
  const shelf = await makeCategory(page, shelfAr, `Lookup shelf ${run}`);

  await page.goto("/ar/catalog/lookups/size-guides");
  await page.getByRole("button", { name: "جدول مقاسات جديد" }).click();
  await page.getByLabel("العنوان بالعربي").fill(`مقاسات ${run}`);
  await page.getByLabel("العنوان بالإنجليزي").fill(`Sizes ${run}`);
  await page.getByLabel("مرتبط بـ").selectOption({ label: `قسم: ${shelfAr}` });

  // The four default columns; one taken away, one row added.
  await page.getByRole("button", { name: "حذف عمود الأرداف" }).click();
  await expect(page.getByLabel(/^عنوان العمود \S+ بالعربي$/)).toHaveCount(3);
  await page.getByLabel("الصف ١، المقاس").fill("S");
  await page.getByLabel("S، الصدر").fill("86");
  await page.getByLabel("S، الخصر").fill("68");
  await page.getByRole("button", { name: "إضافة صف" }).click();
  await page.getByLabel("الصف ٢، المقاس").fill("M");
  await page.getByLabel("M، الصدر").fill("90");
  await page.getByLabel("M، الخصر").fill("72");
  await page.getByLabel("ملاحظات بالعربي").fill("القياسات بالسنتيمتر.");

  await page.getByRole("button", { name: "إضافة الجدول" }).click();
  await expect(toast(page, "أُضيف الجدول")).toBeVisible();
  await expect(page.getByRole("button", { name: new RegExp(`مقاسات ${run}`) })).toBeVisible();

  const guide = (await read<SizeGuide[]>(page, "/size-guides")).find(
    (each) => each.categoryId === shelf,
  );
  expect(guide).toMatchObject({
    titleAr: `مقاسات ${run}`,
    titleEn: `Sizes ${run}`,
    productTypeId: null,
    columns: [
      { headerAr: "المقاس", headerEn: "Size" },
      { headerAr: "الصدر", headerEn: "Bust" },
      { headerAr: "الخصر", headerEn: "Waist" },
    ],
    rows: [
      ["S", "86", "68"],
      ["M", "90", "72"],
    ],
    notesAr: "القياسات بالسنتيمتر.",
  });

  // A second guide cannot take the same category.
  await page.getByRole("button", { name: "جدول مقاسات جديد" }).click();
  await expect(page.getByLabel("مرتبط بـ").locator("option", { hasText: shelfAr })).toHaveCount(0);
});
