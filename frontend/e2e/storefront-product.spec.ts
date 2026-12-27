import { devices, expect, type Page, test } from "@playwright/test";
import type { components } from "../packages/api-client/src/schema";
import { addProductPicture, api, makeCategory, makeProduct, read } from "./support/catalog";
import { dashboardUrl, signIn } from "./support/dashboard";
import { inStore } from "./support/storefront";

type CategoryView = components["schemas"]["CategoryView"];
type ProductView = components["schemas"]["ProductView"];
type Lookup = {
  id: number;
  nameAr: string;
  code: null | string;
  group?: string;
  isActive: boolean;
};

const storefront = process.env.HOME_STOREFRONT_URL ?? "http://localhost:3000";

test.use({ baseURL: dashboardUrl });

/** The header's spoken bag count, "الحقيبة ٤". */
const bagCount = (page: Page) => page.getByRole("status").filter({ hasText: /^الحقيبة / });

/** Raises the quantity stepper from 1 to `quantity`. */
async function setQuantity(page: Page, quantity: number) {
  const stepper = page.getByRole("group", { name: "الكمية" });
  for (let shown = 1; shown < quantity; shown++) await stepper.getByRole("button").last().click();
}

test("a shopper chooses a colour and a size, adds it and keeps the choice in the address (US1)", async ({
  browser,
  page,
}) => {
  test.slow();
  await signIn(page);
  const run = Date.now().toString(36);
  const name = { ar: "فستان بلونين", en: `Two-colour dress ${run}` };
  const categoryId = await makeCategory(page, "فساتين باللون", `Coloured dresses ${run}`, false);
  let productId: number | undefined;

  try {
    const colors = (await read<Lookup[]>(page, "/lookups/colors")).filter((c) => c.isActive);
    const sizes = (await read<Lookup[]>(page, "/lookups/sizes")).filter(
      (s) => s.isActive && s.group === "Clothing" && ["S", "M", "L"].includes(s.code ?? ""),
    );
    expect(colors.length).toBeGreaterThanOrEqual(2);
    expect(sizes).toHaveLength(3);
    const [black, rose] = colors as [Lookup, Lookup];
    const size = (code: string) => {
      const found = sizes.find((s) => s.code === code);
      if (!found) throw new Error(`No size ${code}`);
      return found.id;
    };

    // Black: S and M sold out, L with 6. Rose: S and M with 8, L with 6 (threshold 5: none of them low).
    productId = await makeProduct(page, categoryId, name, { stock: 0, picture: true });
    const { rowVersion } = await read<ProductView>(page, `/products/${productId}`);
    const stock = (colorId: number, code: string, stockQuantity: number) => ({
      colorId,
      sizeId: size(code),
      sku: null,
      stockQuantity,
      isActive: true,
    });
    const saved = await api(page, "PUT", `/products/${productId}/variants`, {
      rowVersion,
      colorIds: [black.id, rose.id],
      sizeIds: sizes.map((s) => s.id),
      rows: [
        stock(black.id, "S", 0),
        stock(black.id, "M", 0),
        stock(black.id, "L", 6),
        stock(rose.id, "S", 8),
        stock(rose.id, "M", 8),
        stock(rose.id, "L", 6),
      ],
    });
    expect(saved.ok(), `variants: ${await saved.text()}`).toBe(true);
    const published = await api(page, "POST", `/products/${productId}/publish`);
    expect(published.ok(), await published.text()).toBe(true);
    const { slug } = await read<CategoryView>(page, `/categories/${categoryId}`);

    await test.step("Arabic desktop: from the category card to the product page", async () => {
      await inStore(page, `${storefront}/ar/c/${slug}`, async () => {
        await expect(page.getByRole("link", { name: name.ar }).first()).toBeVisible({
          timeout: 2000,
        });
      });
      await page.getByRole("link", { name: name.ar }).first().click();
      await expect(page.getByRole("heading", { level: 1, name: name.ar })).toBeVisible();
    });

    await test.step("its only picture takes the whole width of the gallery", async () => {
      const widthOf = async (selector: string) =>
        (await page.locator(selector).boundingBox())?.width ?? 0;
      const gallery = await widthOf(
        '[aria-roledescription="carousel"]:has([data-gallery-viewport])',
      );
      expect(gallery).toBeGreaterThan(400);
      expect(await widthOf("[data-gallery-viewport]")).toBeCloseTo(gallery, 0);
    });

    await test.step("a sold-out size stays in place, named, and offers to notify her (016)", async () => {
      await page.getByRole("radio", { name: black.nameAr }).check();
      await page.getByRole("radio", { name: "M, نفدت الكمية" }).check();
      await expect(page.getByRole("button", { name: "أبلغيني عند التوفر" })).toBeVisible();
      await expect(page.getByRole("button", { name: "أضيفي إلى الحقيبة" })).toBeHidden();
      await page.getByRole("radio", { name: "L", exact: true }).check();
    });

    await test.step("Add without a size asks for one", async () => {
      await page.goto(`${storefront}${new URL(page.url()).pathname}?color=${rose.id}`);
      await page.getByRole("button", { name: "أضيفي إلى الحقيبة" }).click();
      await expect(page.getByRole("alert").filter({ hasText: "اختاري المقاس" })).toBeVisible();
    });

    await test.step("Rose L goes in the bag after approval", async () => {
      await page.getByRole("radio", { name: "L", exact: true }).check();
      await expect(page).toHaveURL(new RegExp(`color=${rose.id}&size=L`));
      await page.getByRole("button", { name: "أضيفي إلى الحقيبة" }).click();
      await expect(bagCount(page)).toHaveText("الحقيبة ١");
    });

    await test.step("a reload keeps the colour and size", async () => {
      await page.reload();
      await expect(page.getByRole("radio", { name: rose.nameAr })).toBeChecked();
      await expect(page.getByRole("radio", { name: "L", exact: true })).toBeChecked();
      await expect(bagCount(page)).toHaveText("الحقيبة ١");
    });

    await test.step("the server refuses a line beyond the stock and the bag stays", async () => {
      await setQuantity(page, 3);
      await page.getByRole("button", { name: "أضيفي إلى الحقيبة" }).click();
      await expect(bagCount(page)).toHaveText("الحقيبة ٤");
      // 4 in the line, 6 in stock, 3 more: the stepper allows it, the server does not.
      await page.getByRole("button", { name: "أضيفي إلى الحقيبة" }).click();
      await expect(page.getByText("لا تتوفر هذه الكمية الآن. جرّبي كمية أقل")).toBeVisible();
      await expect(bagCount(page)).toHaveText("الحقيبة ٤");
    });

    await test.step("Arabic mobile adds a shared link's choice", async () => {
      const context = await browser.newContext({ ...devices["Pixel 7"], colorScheme: "light" });
      try {
        const mobile = await context.newPage();
        const path = new URL(page.url()).pathname;
        await mobile.goto(`${storefront}${path}?color=${rose.id}&size=S`);
        await expect(mobile.getByRole("radio", { name: "S", exact: true })).toBeChecked();
        await mobile.getByRole("button", { name: "أضيفي إلى الحقيبة" }).click();
        await expect(bagCount(mobile)).toHaveText("الحقيبة ١");
      } finally {
        await context.close();
      }
    });

    await test.step("Arabic mobile: the sticky bar follows the main button (US7)", async () => {
      const context = await browser.newContext({ ...devices["Pixel 7"], colorScheme: "light" });
      try {
        const mobile = await context.newPage();
        const path = new URL(page.url()).pathname;
        await mobile.goto(`${storefront}${path}?color=${rose.id}`);
        const bar = mobile.getByRole("region", { name: "إضافة سريعة إلى الحقيبة" });
        // A jump, not a scroll through: the bar must notice the button went from below to above the screen.
        const toTheEnd = () =>
          mobile.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
        await expect(mobile.getByRole("heading", { level: 1, name: name.ar })).toBeVisible();
        await expect(bar).toBeHidden();

        await toTheEnd();
        await expect(bar).toBeVisible();
        await expect(bar).toContainText(/[٠-٩]/);

        // The main button comes first; the open bar holds a second one with the same name.
        await mobile
          .getByRole("button", { name: "أضيفي إلى الحقيبة" })
          .first()
          .scrollIntoViewIfNeeded();
        await expect(bar).toBeHidden();

        // No size yet: the bar's button brings the size picker into view and highlights it.
        await toTheEnd();
        await bar.getByRole("button", { name: "أضيفي إلى الحقيبة" }).click();
        await expect(mobile.getByRole("alert").filter({ hasText: "اختاري المقاس" })).toBeVisible();
        await expect(mobile.locator("[data-asked]")).toHaveClass(/ring-danger/);
        await expect(mobile.getByRole("radio", { name: "S", exact: true })).toBeInViewport();

        await mobile.getByRole("radio", { name: "M", exact: true }).check();
        await toTheEnd();
        await bar.getByRole("button", { name: "أضيفي إلى الحقيبة" }).click();
        await expect(bagCount(mobile)).toHaveText("الحقيبة ١");
      } finally {
        await context.close();
      }

      // Never on a wide screen.
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      await expect(page.locator('section[aria-label="إضافة سريعة إلى الحقيبة"]')).toBeHidden();
    });
  } finally {
    if (productId) expect((await api(page, "DELETE", `/products/${productId}`)).ok()).toBe(true);
    expect((await api(page, "DELETE", `/categories/${categoryId}`)).ok()).toBe(true);
  }
});

test("a shopper explores the gallery, which follows the colour (US3)", async ({
  browser,
  page,
}) => {
  test.slow();
  await signIn(page);
  const run = Date.now().toString(36);
  const name = { ar: "فستان بأربع صور", en: `Four-picture dress ${run}` };
  const categoryId = await makeCategory(page, "فساتين بالصور", `Pictured dresses ${run}`, false);
  let productId: number | undefined;

  try {
    const colors = (await read<Lookup[]>(page, "/lookups/colors")).filter((c) => c.isActive);
    const [size] = (await read<Lookup[]>(page, "/lookups/sizes")).filter(
      (s) => s.isActive && s.group === "Clothing" && s.code === "L",
    );
    expect(colors.length).toBeGreaterThanOrEqual(2);
    const [black, rose] = colors as [Lookup, Lookup];
    if (!size) throw new Error("No size L");

    productId = await makeProduct(page, categoryId, name, { stock: 0, picture: true });
    for (const color of [
      [190, 90, 120],
      [170, 70, 100],
      [60, 60, 60],
    ] as const)
      await addProductPicture(page, productId, [...color]);
    const { rowVersion } = await read<ProductView>(page, `/products/${productId}`);
    const saved = await api(page, "PUT", `/products/${productId}/variants`, {
      rowVersion,
      colorIds: [black.id, rose.id],
      sizeIds: [size.id],
      rows: [black.id, rose.id].map((colorId) => ({
        colorId,
        sizeId: size.id,
        sku: null,
        stockQuantity: 8,
        isActive: true,
      })),
    });
    expect(saved.ok(), `variants: ${await saved.text()}`).toBe(true);
    // The cover and the last picture show every colour; the middle two show rose.
    const { images, slug } = await read<ProductView>(page, `/products/${productId}`);
    const alts = ["الغلاف", "وردي من الأمام", "وردي من الخلف", "تفصيلة القماش"];
    for (const [index, image] of images.entries()) {
      const described = await api(page, "PATCH", `/products/${productId}/images/${image.id}`, {
        altAr: alts[index],
        altEn: null,
        colorId: index === 1 || index === 2 ? rose.id : null,
      });
      expect(described.ok(), `describe: ${await described.text()}`).toBe(true);
    }
    const published = await api(page, "POST", `/products/${productId}/publish`);
    expect(published.ok(), await published.text()).toBe(true);
    const path = `/ar/p/${slug}`;
    const thumbnails = page.locator("[data-gallery-thumbs] button");
    const picture = (alt: string) => page.getByRole("img", { name: alt, exact: true });

    await test.step("Arabic desktop: nothing moves while the pictures load", async () => {
      await page.addInitScript(() => {
        const shifts: number[] = [];
        (window as unknown as { shifts: number[] }).shifts = shifts;
        new PerformanceObserver((list) => {
          for (const entry of list.getEntries() as (PerformanceEntry & { value: number })[])
            shifts.push(entry.value);
        }).observe({ type: "layout-shift", buffered: true });
      });
      await inStore(page, `${storefront}${path}`, async () => {
        await expect(thumbnails).toHaveCount(4, { timeout: 2000 });
      });
      await expect(picture("الغلاف")).toBeVisible();
      await page.waitForLoadState("networkidle");
      const shift = await page.evaluate(() =>
        (window as unknown as { shifts: number[] }).shifts.reduce((sum, value) => sum + value, 0),
      );
      expect(shift).toBeLessThan(0.01);
    });

    await test.step("a thumbnail changes the picture, and hovering zooms it", async () => {
      await page.getByRole("button", { name: "صورة ٤ من ٤" }).click();
      await expect(picture("تفصيلة القماش")).toBeVisible();
      await expect(page.getByRole("button", { name: "صورة ٤ من ٤" })).toHaveAttribute(
        "aria-current",
        "true",
      );
      // The open button covers the picture, so the pointer goes to it.
      await page.getByRole("button", { name: "اعرضي الصورة كاملة: تفصيلة القماش" }).hover();
      await expect(picture("تفصيلة القماش")).toHaveCSS("transform", /matrix\(2, 0, 0, 2/);
    });

    await test.step("rose shows only its pictures, black shows them all", async () => {
      await page.getByRole("radio", { name: rose.nameAr }).check();
      await expect(thumbnails).toHaveCount(2);
      await expect(picture("وردي من الأمام")).toBeVisible();
      await page.getByRole("radio", { name: black.nameAr }).check();
      await expect(thumbnails).toHaveCount(4);
      await expect(picture("الغلاف")).toBeVisible();
    });

    await test.step("the viewer opens right to left and Escape gives focus back", async () => {
      const opener = page.getByRole("button", { name: "اعرضي الصورة كاملة: الغلاف" });
      await opener.click();
      const viewer = page.locator(".yarl__root");
      await expect(viewer).toBeVisible();
      await expect(viewer).toHaveCSS("direction", "rtl");
      await page.keyboard.press("Escape");
      await expect(viewer).toBeHidden();
      await expect(opener).toBeFocused();
    });

    await test.step("an approved add flies the picture she sees to the bag", async () => {
      await page.getByRole("radio", { name: rose.nameAr }).check();
      await page.getByRole("button", { name: "صورة ٢ من ٢" }).click();
      const shown = await picture("وردي من الخلف").evaluate(
        (image: HTMLImageElement) => image.currentSrc,
      );
      await page.getByRole("button", { name: "أضيفي إلى الحقيبة" }).click();
      await expect(page.locator("[data-cart-flight] img")).toHaveAttribute("src", shown);
      await expect(bagCount(page)).toHaveText("الحقيبة ١");
    });

    await test.step("Arabic mobile: a swipe moves the counter", async () => {
      const context = await browser.newContext({ ...devices["Pixel 7"], colorScheme: "light" });
      try {
        const mobile = await context.newPage();
        await mobile.goto(`${storefront}${path}`);
        const counter = mobile.locator("[data-gallery-counter]");
        await expect(counter).toHaveText("١ / ٤");
        const box = await mobile.locator("[data-gallery-viewport]").boundingBox();
        if (!box) throw new Error("The gallery has no box");
        const y = box.y + box.height / 2;
        // Right to left: the next picture waits at the left, so the finger moves to the right.
        await swipe(mobile, box.x + box.width * 0.2, box.x + box.width * 0.85, y);
        await expect(counter).toHaveText("٢ / ٤");
        await expect(mobile.locator("[data-gallery-thumbs] button").nth(1)).toHaveAttribute(
          "aria-current",
          "true",
        );
      } finally {
        await context.close();
      }
    });
  } finally {
    if (productId) expect((await api(page, "DELETE", `/products/${productId}`)).ok()).toBe(true);
    expect((await api(page, "DELETE", `/categories/${categoryId}`)).ok()).toBe(true);
  }
});

test("a shopper sees similar products and the ones she opened before (US6)", async ({ page }) => {
  test.slow();
  await signIn(page);
  const run = Date.now().toString(36);
  const categoryId = await makeCategory(page, "فساتين مشابهة", `Similar dresses ${run}`, false);
  const first = { ar: `فستان الأول ${run}`, en: `Dress 1 ${run}` };
  const second = { ar: `فستان الثاني ${run}`, en: `Dress 2 ${run}` };
  const third = { ar: `فستان الثالث ${run}`, en: `Dress 3 ${run}` };
  const ids: number[] = [];

  try {
    for (const name of [first, second, third]) {
      ids.push(
        await makeProduct(page, categoryId, name, { stock: 8, picture: true, publish: true }),
      );
    }
    const slugs = await Promise.all(
      ids.map(async (id) => (await read<ProductView>(page, `/products/${id}`)).slug),
    );
    const similar = page.getByRole("region", { name: "منتجات مشابهة" });
    const recent = page.getByRole("region", { name: "شاهدتِ مؤخراً" });
    const titles = (row: typeof similar) => row.getByRole("heading", { level: 3 });

    await test.step("the first page shows the others of its category, newest first, and no recently viewed row", async () => {
      await inStore(page, `${storefront}/ar/p/${slugs[0]}`, async () => {
        await expect(titles(similar)).toHaveText([third.ar, second.ar], { timeout: 2000 });
      });
      await expect(page.getByRole("heading", { level: 1, name: first.ar })).toBeVisible();
      await expect(recent).toHaveCount(0);
    });

    await test.step("later pages list the products opened before, newest first", async () => {
      await page.goto(`${storefront}/ar/p/${slugs[1]}`);
      await expect(titles(recent)).toHaveText([first.ar]);
      await expect(titles(similar)).toHaveText([third.ar, first.ar]);

      await page.goto(`${storefront}/ar/p/${slugs[2]}`);
      await expect(titles(recent)).toHaveText([second.ar, first.ar]);
      await recent.getByRole("link", { name: first.ar }).first().click();
      await expect(page.getByRole("heading", { level: 1, name: first.ar })).toBeVisible();
      await expect(titles(recent)).toHaveText([third.ar, second.ar]);
    });

    await test.step("a product taken off sale leaves the row", async () => {
      expect((await api(page, "POST", `/products/${ids[1]}/archive`)).ok()).toBe(true);
      await page.goto(`${storefront}/en/p/${slugs[0]}`);
      await expect(
        page.getByRole("region", { name: "Recently viewed" }).getByRole("heading", { level: 3 }),
      ).toHaveText([third.en]);
    });
  } finally {
    for (const id of ids) expect((await api(page, "DELETE", `/products/${id}`)).ok()).toBe(true);
    expect((await api(page, "DELETE", `/categories/${categoryId}`)).ok()).toBe(true);
  }
});

test("product metadata and structured data are in the server HTML (FR-008)", async ({ page }) => {
  test.slow();
  await signIn(page);
  const run = Date.now().toString(36);
  const name = { ar: "فستان حرير", en: `Silk dress ${run}` };
  const categoryName = { ar: "فساتين حرير", en: `Silk dresses ${run}` };
  const categoryId = await makeCategory(page, categoryName.ar, categoryName.en, false);
  let productId: number | undefined;

  try {
    productId = await makeProduct(page, categoryId, name, {
      stock: 2,
      picture: true,
      publish: true,
    });
    const { slug, price } = await read<ProductView>(page, `/products/${productId}`);

    for (const locale of ["ar", "en"] as const) {
      // An HTML-limited crawler receives metadata in the head without running JavaScript.
      const path = `/${locale}/p/${slug}`;
      const response = await page.request.get(`${storefront}${path}?color=42&size=L`, {
        headers: { "User-Agent": "Twitterbot" },
      });
      expect(response.ok()).toBe(true);
      const result = await page.evaluate(
        (html) => {
          const document = new DOMParser().parseFromString(html, "text/html");
          const alternate = (language: string) =>
            document.head.querySelector(`link[hreflang="${language}"]`)?.getAttribute("href");
          const json = document.querySelector('script[type="application/ld+json"]')?.textContent;
          return {
            title: document.title,
            canonical: document.head.querySelector('link[rel="canonical"]')?.getAttribute("href"),
            ar: alternate("ar"),
            en: alternate("en"),
            image: document.head
              .querySelector('meta[property="og:image"]')
              ?.getAttribute("content"),
            json: json ? JSON.parse(json) : null,
          };
        },
        await response.text(),
      );

      expect(result.title).toContain(name[locale]);
      expect(result.canonical).toMatch(new RegExp(`${path}$`));
      expect(result.ar).toMatch(new RegExp(`/ar/p/${slug}$`));
      expect(result.en).toMatch(new RegExp(`/en/p/${slug}$`));
      expect(result.image).toContain(`/api/share-image/product/${slug}?v=`);
      expect(result.json).toMatchObject({
        "@graph": [
          {
            "@type": "Product",
            name: name[locale],
            offers: { price, priceCurrency: "EGP", availability: "https://schema.org/InStock" },
          },
          {
            "@type": "BreadcrumbList",
            itemListElement: [
              { position: 1 },
              { position: 2, name: categoryName[locale] },
              { position: 3, name: name[locale] },
            ],
          },
        ],
      });
      expect(result.json["@graph"][0]).not.toHaveProperty("aggregateRating");
    }
  } finally {
    if (productId) expect((await api(page, "DELETE", `/products/${productId}`)).ok()).toBe(true);
    expect((await api(page, "DELETE", `/categories/${categoryId}`)).ok()).toBe(true);
  }
});

/** A finger drag across the page, as touch events, from `from` to `to` at height `y`. */
async function swipe(page: Page, from: number, to: number, y: number) {
  const session = await page.context().newCDPSession(page);
  const point = (x: number) => [{ x, y }];
  await session.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: point(from) });
  for (let step = 1; step <= 8; step++)
    await session.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: point(from + ((to - from) * step) / 8),
    });
  await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
}
