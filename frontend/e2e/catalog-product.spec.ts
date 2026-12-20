import { deflateSync, crc32 } from "node:zlib";
import { expect, type Page, test } from "@playwright/test";
import type { components } from "../packages/api-client/src/schema";
import { toast } from "./support/admins";
import { dashboardUrl, signIn } from "./support/dashboard";

type ProductView = components["schemas"]["ProductView"];
type CategoryNode = components["schemas"]["CategoryNode"];
type Lookup = {
  id: number;
  nameAr: string;
  code: null | string;
  group: null | string;
  isActive: boolean;
};

/** On the real API: a product made, refused, published and saved from two tabs (US2). */
test.use({ baseURL: dashboardUrl });

const leftover = /^(Satin dress|Gowns) [0-9a-z]{8,}$/;

/** The API as the signed-in admin: a fresh access token from her refresh cookie. */
async function api(page: Page, method: "GET" | "POST" | "DELETE", path: string, body?: object) {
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

/** A plain PNG of one colour, so that each of the six pictures is a different file. */
function png(width: number, height: number, [r, g, b]: [number, number, number]) {
  const chunk = (type: string, data: Buffer) => {
    const head = Buffer.alloc(4);
    head.writeUInt32BE(data.length);
    const named = Buffer.concat([Buffer.from(type, "ascii"), data]);
    const check = Buffer.alloc(4);
    check.writeUInt32BE(crc32(named));
    return Buffer.concat([head, named, check]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.writeUInt8(8, 8); // 8 bits a channel
  header.writeUInt8(2, 9); // RGB
  const row = Buffer.alloc(1 + width * 3);
  for (let x = 0; x < width; x++) row.set([r, g, b], 1 + x * 3);
  const pixels = Buffer.concat(Array.from({ length: height }, () => row));
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(pixels)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

const pictures = Array.from({ length: 6 }, (_, at) => ({
  name: `dress-${at + 1}.png`,
  mimeType: "image/png",
  buffer: png(400, 500, [200 - at * 20, 80 + at * 15, 120 + at * 10]),
}));

/** Removes this test's products and category, and any an interrupted earlier run left. */
async function cleanUp(page: Page) {
  const found = await read<{ items: { id: number; nameEn: null | string }[] }>(
    page,
    "/products?q=Satin%20dress&pageSize=100",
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

const englishTab = (page: Page) =>
  page
    .getByRole("tablist", { name: "لغة البيانات الأساسية" })
    .getByRole("tab", { name: /English/ });
const price = (page: Page) => page.getByLabel("السعر", { exact: true });
const weight = (page: Page) => page.getByLabel("الوزن (جرام)");
const description = (page: Page) => page.getByRole("textbox", { name: "الوصف الكامل" });

test("a dress with 2 colours × 3 sizes and 6 pictures is refused, published and saved from two tabs", async ({
  page,
}) => {
  test.slow(); // Six uploads, each re-encoded at several widths.
  const run = `${Date.now().toString(36)}${test.info().repeatEachIndex}`;
  const name = { ar: `فستان ستان ${run}`, en: `Satin dress ${run}` };
  await signIn(page);
  await cleanUp(page);

  const made = await api(page, "POST", "/categories", {
    nameAr: `فساتين سواريه ${run}`,
    nameEn: `Gowns ${run}`,
    slug: null,
    parentId: null,
    descriptionAr: null,
    descriptionEn: null,
    imageUrl: null,
    bannerImageUrl: null,
    showOnHome: false,
    homeProductsCount: null,
    isActive: true,
    seoTitleAr: null,
    seoTitleEn: null,
    seoDescriptionAr: null,
    seoDescriptionEn: null,
  });
  expect(made.ok()).toBe(true);
  const category = (await made.json()) as { id: number };
  const colors = (await read<Lookup[]>(page, "/lookups/colors")).filter((c) => c.isActive);
  const sizes = (await read<Lookup[]>(page, "/lookups/sizes")).filter(
    (s) => s.isActive && s.group === "Clothing" && ["S", "M", "L"].includes(s.code ?? ""),
  );
  expect(colors.length).toBeGreaterThanOrEqual(2);
  expect(sizes).toHaveLength(3);
  const [first, second] = colors as [Lookup, Lookup];

  // A draft needs only the Arabic name and where it belongs.
  await page.goto("/ar/catalog/products/new");
  await expect(page.getByRole("heading", { level: 1, name: "منتج جديد" })).toBeVisible();
  await page.getByLabel("اسم المنتج").fill(name.ar);
  await description(page).click();
  await page.keyboard.type("فستان طويل من الستان بأكمام واسعة.");
  await page.getByLabel("القسم").selectOption(String(category.id));
  await page.getByLabel("النوع").selectOption({ index: 1 });
  await page.getByLabel("الفئة العمرية").selectOption({ index: 1 });
  await price(page).fill("1890");
  await page.getByRole("button", { name: "حفظ كمسودة" }).click();
  await expect(toast(page, "حُفظ المنتج كمسودة.")).toBeVisible();
  await page.waitForURL(/\/ar\/catalog\/products\/\d+\/edit$/);
  const id = Number(/products\/(\d+)\/edit/.exec(page.url())?.[1]);
  await expect(page.getByRole("heading", { level: 1, name: name.ar })).toBeVisible();

  // Two colours × three sizes make six rows, four pieces each.
  await page.getByRole("button", { name: first.nameAr, exact: true }).click();
  await page.getByRole("button", { name: second.nameAr, exact: true }).click();
  for (const size of sizes) {
    await page.getByRole("button", { name: size.code ?? "", exact: true }).click();
  }
  await expect(page.getByText("٢ × ٣ = ٦ متغيرات")).toBeVisible();
  await page.getByLabel("ضبط كل الكميات على").fill("4");
  await page.getByRole("button", { name: "تطبيق" }).click();
  await page.getByRole("button", { name: "حفظ كمسودة" }).click();
  await expect(toast(page, "حُفظت المسودة.")).toBeVisible();

  // Six pictures in one go; the first is the cover, the second the hover picture.
  await page.getByLabel("اختيار صور").setInputFiles(pictures);
  const thumbnails = page.getByRole("list", { name: "صور المنتج" }).getByRole("listitem");
  await expect(thumbnails).toHaveCount(6, { timeout: 60_000 });
  await expect(thumbnails.nth(0)).toContainText("الغلاف");
  await expect(thumbnails.nth(1)).toContainText("صورة التمرير");

  // Without English, publishing is refused with what is missing, and the English tab opens.
  await page.getByRole("button", { name: "نشر", exact: true }).click();
  const refusal = page.getByRole("alert").filter({ hasText: "لم يُنشر المنتج" });
  await expect(refusal).toContainText("الاسم بالإنجليزي");
  await expect(refusal).toContainText("الوصف بالإنجليزي");
  await expect(englishTab(page)).toHaveAttribute("aria-selected", "true");
  expect((await read<ProductView>(page, `/products/${id}`)).status).toBe("Draft");

  await page.getByLabel("اسم المنتج").fill(name.en);
  await description(page).click();
  await page.keyboard.type("A long satin dress with wide sleeves.");
  await page.getByRole("button", { name: "نشر", exact: true }).click();
  await expect(toast(page, "نُشر المنتج.")).toBeVisible();
  await expect(page.getByRole("button", { name: "حفظ التغييرات" })).toBeDisabled();

  // Read back as an admin: published once, with every variant and picture.
  let saved = await read<ProductView>(page, `/products/${id}`);
  expect(saved).toMatchObject({ status: "Active", nameAr: name.ar, nameEn: name.en, price: 1890 });
  expect(saved.publishedAt).not.toBeNull();
  expect(saved.descriptionHtmlEn).toContain("A long satin dress");
  expect(saved.variants).toHaveLength(6);
  expect(new Set(saved.variants.map((v) => `${v.colorId}-${v.sizeId}`)).size).toBe(6);
  for (const variant of saved.variants) {
    expect(variant).toMatchObject({ stockQuantity: 4, isActive: true });
    expect(variant.sku).toBeTruthy();
  }
  expect(new Set(saved.variants.map((v) => v.sku)).size).toBe(6);
  expect(saved.images.map((image) => image.displayOrder)).toEqual([1, 2, 3, 4, 5, 6]);
  expect(saved.images[0]?.url).toMatch(/\.webp$/);
  expect(saved.missingForPublish).toEqual([]);

  // A second tab changes the price first; this one, still on the old copy, changes the weight.
  const other = await page.context().newPage();
  await other.goto(`/ar/catalog/products/${id}/edit`);
  await expect(other.getByRole("heading", { level: 1, name: name.ar })).toBeVisible();
  await price(other).fill("1950");
  await other.getByRole("button", { name: "حفظ التغييرات" }).click();
  await expect(toast(other, "حُفظت التغييرات")).toBeVisible();
  await other.close();

  await weight(page).fill("650");
  await page.getByRole("button", { name: "حفظ التغييرات" }).click();
  const conflict = page
    .getByRole("alert")
    .filter({ hasText: "مسؤول آخر حفظ تغييرات على نفس البيانات" });
  await expect(conflict).toBeVisible();
  await expect(conflict).toContainText("الوزن (جرام)");
  expect((await read<ProductView>(page, `/products/${id}`)).weightGrams).toBeNull();

  // Her change goes on top of the newest copy and is kept; nothing of the other tab is lost.
  await conflict.getByRole("button", { name: "تطبيق تغييراتي على أحدث نسخة" }).click();
  await expect(price(page)).toHaveValue("1950");
  await expect(weight(page)).toHaveValue("650");
  await page.getByRole("button", { name: "حفظ التغييرات" }).click();
  await expect(toast(page, "حُفظت التغييرات")).toBeVisible();
  saved = await read<ProductView>(page, `/products/${id}`);
  expect(saved).toMatchObject({ price: 1950, weightGrams: 650, status: "Active" });
});
