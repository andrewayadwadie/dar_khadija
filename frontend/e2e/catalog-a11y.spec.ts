import { crc32, deflateSync } from "node:zlib";
import { expect, type Page, test } from "@playwright/test";
import { expectAccessible, expectToFitEveryWidth } from "./support/admins";
import { dashboardUrl, signIn } from "./support/dashboard";

/**
 * 004 T064 and 008 T055, on the real API: every catalogue screen and the search page in Arabic and English, light and dark, on a desktop and a
 * phone, with the keyboard and without movement. The other catalogue specs check what the screens do; the
 * tree, the arrange grid and the lookups are reordered by keyboard there, the pictures here.
 */
test.use({ baseURL: dashboardUrl });

const synonym = "a11yword";
const leftover = /^A11y (dress|gowns) [0-9a-z]{8,}$/;

async function api(
  page: Page,
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE",
  path: string,
  body?: object,
) {
  const renewal = await page.request.post("/api/v1/admin/auth/refresh", {
    headers: { Origin: dashboardUrl },
  });
  const { accessToken } = (await renewal.json()) as { accessToken: string };
  const answer = await page.request.fetch(`/api/v1/admin${path}`, {
    method,
    headers: { Authorization: `Bearer ${accessToken}`, Origin: dashboardUrl },
    ...(body && { data: body }),
  });
  expect(answer.ok(), `${method} ${path}: ${await answer.text()}`).toBe(true);
  return answer.status() === 204 ? null : answer.json();
}

function png([r, g, b]: [number, number, number]) {
  const chunk = (type: string, data: Buffer) => {
    const head = Buffer.alloc(4);
    head.writeUInt32BE(data.length);
    const named = Buffer.concat([Buffer.from(type, "ascii"), data]);
    const check = Buffer.alloc(4);
    check.writeUInt32BE(crc32(named));
    return Buffer.concat([head, named, check]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(300, 0);
  header.writeUInt32BE(400, 4);
  header.writeUInt8(8, 8);
  header.writeUInt8(2, 9);
  const row = Buffer.alloc(1 + 300 * 3);
  for (let x = 0; x < 300; x++) row.set([r, g, b], 1 + x * 3);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(Buffer.concat(Array.from({ length: 400 }, () => row)))),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

interface Made {
  categoryId: number;
  productId: number;
  run: string;
}

interface PopularText {
  textAr: string;
  textEn: string;
}

let popularBefore: PopularText[] | undefined;

/** A report with a row in both tables, two popular searches and a synonym group. */
async function makeSearches(page: Page, run: string) {
  for (const q of [`A11y dress ${run}`, `بحث بلا نتيجة ${run}`]) {
    const sent = await page.request.post("/api/v1/search/log?lang=ar", { data: { q } });
    expect(sent.status(), await sent.text()).toBe(204);
  }
  const saved = (await api(page, "GET", "/popular-searches")) as PopularText[];
  popularBefore = saved.map(({ textAr, textEn }) => ({ textAr, textEn }));
  await api(page, "PUT", "/popular-searches", {
    items: [
      { textAr: "فساتين سهرة", textEn: "Evening dresses" },
      { textAr: "عبايات مطرزة", textEn: "Embroidered abayas" },
    ],
  });
  await api(page, "POST", "/search-synonyms", { words: [`${synonym}${run}`, `عباية${run}`] });
}

/** A category with one product of 2 colours × 2 sizes, 3 pictures and low stock, as a best seller. */
async function makeCatalogue(page: Page): Promise<Made> {
  const run = Date.now().toString(36);
  const lookup = (extra: object) => ({
    nameAr: null,
    nameEn: null,
    slug: null,
    isActive: true,
    hex: null,
    minAge: null,
    maxAge: null,
    code: null,
    group: null,
    ...extra,
  });
  const named = (ar: string, en: string) =>
    lookup({ nameAr: `${ar} ${run}`, nameEn: `${en} ${run}` });
  const type = await api(page, "POST", "/lookups/product-types", named("فستان", "Dress"));
  const age = await api(page, "POST", "/lookups/age-groups", named("نساء", "Women"));
  // One tag left to choose, else the editor's list of tags is off and Tab passes it by.
  await api(page, "POST", "/lookups/tags", named("وسم", "A11y tag"));
  const colors = [
    await api(page, "POST", "/lookups/colors", { ...named("كحلي", "Navy"), hex: "#1F2A44" }),
    await api(page, "POST", "/lookups/colors", { ...named("بيج", "Beige"), hex: "#D8C3A5" }),
  ];
  const sizes = [
    await api(
      page,
      "POST",
      "/lookups/sizes",
      lookup({ code: `M${run}`.slice(0, 10), group: "Clothing" }),
    ),
    await api(
      page,
      "POST",
      "/lookups/sizes",
      lookup({ code: `L${run}`.slice(0, 10), group: "Clothing" }),
    ),
  ];
  const category = await api(page, "POST", "/categories", {
    nameAr: `فساتين سهلة الوصول ${run}`,
    nameEn: `A11y gowns ${run}`,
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
  const product = await api(page, "POST", "/products", {
    nameAr: `فستان مطرز طويل ${run}`,
    nameEn: `A11y dress ${run}`,
    slug: null,
    shortDescriptionAr: "تطريز يدوي على الأكمام",
    shortDescriptionEn: "Hand embroidery on the sleeves",
    descriptionHtmlAr: `<h2>عن القطعة</h2><p>${"قماش ناعم وتفصيل مريح. ".repeat(20)}</p>`,
    descriptionHtmlEn: "<p>Soft fabric and an easy cut.</p>",
    categoryId: category.id,
    productTypeId: type.id,
    ageGroupId: age.id,
    materialId: null,
    fitId: null,
    seasonId: null,
    price: 1890,
    compareAtPrice: 2200,
    costPrice: 900,
    newUntil: null,
    careAr: null,
    careEn: null,
    modelInfoAr: null,
    modelInfoEn: null,
    videoUrl: null,
    weightGrams: 600,
    searchKeywordsAr: null,
    searchKeywordsEn: null,
    seoTitleAr: null,
    seoTitleEn: null,
    seoDescriptionAr: null,
    seoDescriptionEn: null,
    tagIds: [],
    occasionIds: [],
    rowVersion: null,
  });
  const saved = await api(page, "PUT", `/products/${product.id}/variants`, {
    rowVersion: product.rowVersion,
    colorIds: colors.map((color) => color.id),
    sizeIds: sizes.map((size) => size.id),
    rows: colors.flatMap((color, c) =>
      sizes.map((size, s) => ({
        colorId: color.id,
        sizeId: size.id,
        sku: null,
        stockQuantity: c + s, // one row has none, one is low
        isActive: true,
      })),
    ),
  });
  await api(page, "POST", `/variants/${saved.variants[1].id}/stock-adjust`, {
    change: 2,
    reason: "Restock",
    note: "وصلت من الورشة",
  });
  const renewal = await page.request.post("/api/v1/admin/auth/refresh", {
    headers: { Origin: dashboardUrl },
  });
  const { accessToken } = (await renewal.json()) as { accessToken: string };
  const upload = await page.request.post(`/api/v1/admin/products/${product.id}/images`, {
    headers: { Authorization: `Bearer ${accessToken}`, Origin: dashboardUrl },
    multipart: Object.fromEntries(
      (
        [
          [180, 40, 90],
          [30, 50, 90],
          [210, 190, 160],
        ] as const
      ).map((rgb, at) => [
        `files${at}`,
        { name: `a11y-${at}.png`, mimeType: "image/png", buffer: png([...rgb]) },
      ]),
    ),
  });
  expect(upload.ok(), await upload.text()).toBe(true);
  await api(page, "POST", `/products/${product.id}/publish`);
  await api(page, "PATCH", `/products/${product.id}/best-seller`, { isBestSeller: true });
  return { categoryId: category.id, productId: product.id, run };
}

async function cleanUp(page: Page) {
  const found = await api(page, "GET", "/products?q=A11y%20dress&pageSize=100");
  for (const product of found.items.filter((each: { nameEn: string | null }) =>
    leftover.test(each.nameEn ?? ""),
  )) {
    await api(page, "DELETE", `/products/${product.id}`);
  }
  const tree = await api(page, "GET", "/categories");
  for (const node of tree.filter((each: { nameEn: string }) => leftover.test(each.nameEn))) {
    await api(page, "DELETE", `/categories/${node.id}`);
  }
  const groups = (await api(page, "GET", "/search-synonyms")) as { id: number; words: string[] }[];
  for (const group of groups.filter(({ words }) => words.some((w) => w.startsWith(synonym)))) {
    await api(page, "DELETE", `/search-synonyms/${group.id}`);
  }
  if (popularBefore) {
    await api(page, "PUT", "/popular-searches", { items: popularBefore });
    popularBefore = undefined;
  }
}

const screens = ({ categoryId, productId }: Made) => [
  "/catalog/categories",
  "/catalog/products",
  "/catalog/products/new",
  `/catalog/products/${productId}/edit`,
  `/catalog/products/${productId}/stock`,
  `/catalog/arrange/${categoryId}`,
  "/catalog/best-sellers",
  "/catalog/stock/low",
  "/catalog/lookups",
  "/catalog/lookups/colors",
  "/catalog/lookups/sizes",
  "/catalog/lookups/size-guides",
  "/insights/search",
  "/insights/search?tab=popular",
  "/insights/search?tab=synonyms",
];

let made: Made;

test.beforeEach(async ({ page }) => {
  await signIn(page);
  await cleanUp(page);
  made = await makeCatalogue(page);
  await makeSearches(page, made.run);
});

test.afterEach(async ({ page }) => {
  await cleanUp(page);
});

async function settle(page: Page) {
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: /^(Loading|جارٍ)/ })).toHaveCount(0);
}

// Arabic and light first, as everywhere; then English, then dark.
for (const [locale, colorScheme] of [
  ["ar", "light"],
  ["en", "light"],
  ["ar", "dark"],
  ["en", "dark"],
] as const) {
  test(`every catalogue screen is accessible and fits, ${locale} ${colorScheme}`, async ({
    page,
  }) => {
    test.setTimeout(240_000);
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    for (const screen of screens(made)) {
      await page.setViewportSize({ width: 1280, height: 900 });
      await page.goto(`/${locale}${screen}`);
      await expect(page.locator("html")).toHaveAttribute("dir", locale === "ar" ? "rtl" : "ltr");
      await settle(page);
      await test.step(`${screen} at 1280`, () => expectAccessible(page));
      await test.step(`${screen} from 320 to 1440`, () => expectToFitEveryWidth(page));
      await page.setViewportSize({ width: 390, height: 844 });
      await test.step(`${screen} at 390`, () => expectAccessible(page));
    }
  });
}

/** The names of the controls Tab reaches, each visible and with a focus ring. */
async function tabStops(page: Page, count: number) {
  const names: string[] = [];
  for (let step = 0; step < count; step++) {
    await page.keyboard.press("Tab");
    const stop = await page.evaluate(() => {
      const element = document.activeElement as HTMLInputElement | null;
      if (!element || element === document.body) return null;
      const box = element.getBoundingClientRect();
      const ringed = [element, element.parentElement, element.parentElement?.parentElement].some(
        (each) => each && getComputedStyle(each).outlineStyle !== "none",
      );
      return {
        name:
          element.getAttribute("aria-label") ??
          (element.labels?.[0]?.textContent || element.textContent || "").trim(),
        visible: box.width > 0 && box.height > 0,
        ring: ringed,
      };
    });
    if (!stop) break;
    expect(stop.name, `stop ${step} has a name`).not.toBe("");
    expect(stop.visible, `stop ${step} (${stop.name}) is visible`).toBe(true);
    expect(stop.ring, `stop ${step} (${stop.name}) shows focus`).toBe(true);
    names.push(stop.name);
  }
  return names;
}

test("the keyboard goes through the product editor with a visible focus", async ({ page }) => {
  await page.goto(`/ar/catalog/products/${made.productId}/edit`);
  await settle(page);
  // The main column: texts, pictures, variants.
  await page.getByLabel("اسم المنتج").focus();
  expect((await tabStops(page, 40)).join(" | ")).toContain("اختيار صور");
  // The side column: status, category and best seller, then prices.
  await page.getByLabel("السعر", { exact: true }).focus();
  expect((await tabStops(page, 8)).length).toBeGreaterThan(3);
});

test("the search page works from the keyboard", async ({ page }) => {
  await page.goto("/ar/insights/search");
  await settle(page);
  await expect(page.getByRole("table")).toHaveCount(2);
  const tabs = page.getByRole("navigation", { name: "البحث في المتجر" });
  await tabs.getByRole("link").first().focus();
  // The other two tabs, both dates (a stop for each part) with their button, then the table and its rows.
  const stops = (await tabStops(page, 14)).join(" | ");
  for (const name of ["المرادفات", "عرض الفترة", "إضافة للشائعة"]) expect(stops).toContain(name);

  // An unanswered search becomes a group of synonyms without the mouse.
  const missed = `بحث بلا نتيجة ${made.run}`;
  const row = page.getByRole("table", { name: "بحث بلا نتائج" }).getByRole("row");
  await row
    .filter({ hasText: missed })
    .getByRole("button", { name: /إضافة مرادف/ })
    .focus();
  await page.keyboard.press("Enter");
  const form = page.getByRole("dialog", { name: "مجموعة جديدة" });
  const word = form.getByLabel("كلمة", { exact: true });
  await expect(word).toHaveValue(missed);
  await expectAccessible(page);
  await word.focus();
  for (const each of [`${synonym}x${made.run}`, `جلابية${made.run}`]) {
    await page.keyboard.press("ControlOrMeta+A");
    await page.keyboard.type(each);
    await page.keyboard.press("Enter");
    await expect(form.getByRole("list", { name: "كلمات المجموعة" })).toContainText(each);
    await expect(word).toBeFocused();
  }
  await expectAccessible(page);
  await form.getByRole("button", { name: "حفظ المجموعة" }).focus();
  await page.keyboard.press("Enter");
  await expect(form).toBeHidden();
  const groups = page.getByRole("list", { name: "مجموعات المرادفات" });
  await expect(groups).toContainText(`${synonym}x${made.run}`);

  // The popular searches change places with the keyboard.
  await page.goto("/ar/insights/search?tab=popular");
  const list = page.getByRole("list", { name: "عمليات البحث الشائعة" }).getByRole("listitem");
  await expect(list).toHaveCount(2);
  await list.first().getByRole("button").first().focus();
  await page.keyboard.press("Space");
  await page.waitForTimeout(100); // As with the pictures below.
  await page.keyboard.press("ArrowDown");
  await page.waitForTimeout(100);
  await page.keyboard.press("Space");
  await expect(page.getByLabel("النص بالعربية").first()).toHaveValue("عبايات مطرزة");
  await expectAccessible(page);
});

test("the pictures are put in order with the keyboard", async ({ page }) => {
  await page.goto(`/ar/catalog/products/${made.productId}/edit`);
  await settle(page);
  const thumbnails = page.getByRole("list", { name: "صور المنتج" }).getByRole("listitem");
  await expect(thumbnails).toHaveCount(3);
  const before = await api(page, "GET", `/products/${made.productId}`);
  const first = before.images[0].id;

  await page.getByRole("button", { name: /^تغيير مكان الصورة ١/ }).focus();
  await page.keyboard.press("Space");
  await expect(page.getByText(/تم رفع الصورة ١/)).toBeAttached();
  // A row of pictures: in Arabic the next place is to the left.
  // dnd-kit listens for the next key only a moment after the last one.
  await page.waitForTimeout(100);
  await page.keyboard.press("ArrowLeft");
  await page.waitForTimeout(100);
  await page.keyboard.press("Space");
  await expect(page.getByText(/تم تثبيت الصورة ١ في المكان ٢ من ٣/)).toBeAttached();
  // The new order is saved with the rest of the product.
  await page.getByRole("button", { name: "حفظ التغييرات" }).click();
  await expect(page.getByRole("status").filter({ hasText: "حُفظت التغييرات" })).toBeVisible();

  await expect
    .poll(async () => (await api(page, "GET", `/products/${made.productId}`)).images[1].id)
    .toBe(first);
});

/** Layout shifts since the page loaded, without those that follow a click or a key. */
async function layoutShift(page: Page) {
  return page.evaluate(
    () =>
      new Promise<number>((done) => {
        let total = 0;
        new PerformanceObserver((list) => {
          for (const entry of list.getEntries() as (PerformanceEntry & {
            value: number;
            hadRecentInput: boolean;
          })[]) {
            if (!entry.hadRecentInput) total += entry.value;
          }
        }).observe({ type: "layout-shift", buffered: true });
        setTimeout(() => done(total), 1500);
      }),
  );
}

test("the catalogue screens do not move while they load", async ({ page }) => {
  test.setTimeout(180_000);
  for (const reducedMotion of ["reduce", "no-preference"] as const) {
    await page.emulateMedia({ reducedMotion });
    for (const screen of screens(made)) {
      for (const size of [
        { width: 390, height: 844 },
        { width: 1440, height: 900 },
      ]) {
        await page.setViewportSize(size);
        await page.goto(`/ar${screen}`);
        await settle(page);
        expect(await layoutShift(page), `${screen} ${size.width}px ${reducedMotion}`).toBeLessThan(
          0.01,
        );
      }
    }
  }
});
