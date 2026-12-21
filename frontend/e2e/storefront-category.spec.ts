import { devices, expect, type Locator, type Page, test } from "@playwright/test";
import type { components } from "../packages/api-client/src/schema";
import { addProductPicture, api, makeCategory, makeProduct, read } from "./support/catalog";
import { dashboardUrl, signIn } from "./support/dashboard";
import { inStore } from "./support/storefront";

type CategoryView = components["schemas"]["CategoryView"];

const storefront = process.env.HOME_STOREFRONT_URL ?? "http://localhost:3000";

test.use({ baseURL: dashboardUrl });

test("category cards preview on hover and swipe in both reading directions", async ({
  browser,
  page,
}) => {
  test.slow();
  await signIn(page);
  const run = Date.now().toString(36);
  const name = { ar: "فستان بأربع صور", en: `Four-photo dress ${run}` };
  const categoryId = await makeCategory(page, "فساتين مصوّرة", `Photographed dresses ${run}`, false);
  let productId: number | undefined;

  try {
    productId = await makeProduct(page, categoryId, name, { stock: 8, picture: true });
    await addProductPicture(page, productId, [35, 90, 140]);
    await addProductPicture(page, productId, [160, 140, 95]);
    await addProductPicture(page, productId, [60, 120, 90]);
    const published = await api(page, "POST", `/products/${productId}/publish`);
    expect(published.ok(), await published.text()).toBe(true);
    const { slug } = await read<CategoryView>(page, `/categories/${categoryId}`);

    await test.step("Arabic desktop reveals the second picture on hover", async () => {
      const card = page
        .getByRole("article")
        .filter({ has: page.getByRole("link", { name: name.ar }) });
      await inStore(page, `${storefront}/ar/c/${slug}`, async () => {
        await expect(card).toBeVisible({ timeout: 2000 });
      });
      const photo = card.getByRole("img", { name: name.ar });
      const cover = await photo.getAttribute("src");
      await card.locator("[data-card-viewport]").hover();
      await expect(card.getByRole("button", { name: "صورة ٢ من ٤" })).toHaveAttribute(
        "aria-current",
        "true",
      );
      await expect(photo).not.toHaveAttribute("src", cover ?? "");
      await expect(photo.locator("..")).toHaveCSS("transition-property", "opacity");

      await page.emulateMedia({ reducedMotion: "reduce" });
      await expect(photo.locator("..")).toHaveCSS("transition-duration", "0s");
    });

    for (const locale of ["ar", "en"] as const) {
      await test.step(`${locale} touch swipe follows the reading direction`, async () => {
        const context = await browser.newContext({ ...devices["Pixel 7"], colorScheme: "light" });
        try {
          const mobile = await context.newPage();
          await mobile.goto(`${storefront}/${locale}/c/${slug}`);
          const direction = locale === "ar" ? "rtl" : "ltr";
          await expect(mobile.locator("html")).toHaveAttribute("dir", direction);
          const card = mobile
            .getByRole("article")
            .filter({ has: mobile.getByRole("link", { name: name[locale] }) });
          const photo = card.getByRole("img", { name: name[locale] });
          await photo.scrollIntoViewIfNeeded();
          const cover = await photo.getAttribute("src");
          const viewport = card.locator("[data-card-viewport]");
          await expect(viewport).toHaveCSS("touch-action", "pan-y");
          const rect = await viewport.boundingBox();
          if (!rect) throw new Error("Product card viewport is missing");
          const touch = await context.newCDPSession(mobile);
          const delta = direction === "rtl" ? 1 : -1;
          const start = rect.x + rect.width * (direction === "rtl" ? 0.2 : 0.8);
          const y = rect.y + rect.height / 2;
          await touch.send("Input.dispatchTouchEvent", {
            type: "touchStart",
            touchPoints: [{ x: start, y }],
          });
          for (let step = 1; step <= 6; step += 1) {
            const x = start + (delta * rect.width * step) / 10;
            await touch.send("Input.dispatchTouchEvent", {
              type: "touchMove",
              touchPoints: [{ x, y }],
            });
          }
          await touch.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });

          const second = locale === "ar" ? "صورة ٢ من ٤" : "Image 2 of 4";
          await expect(card.getByRole("button", { name: second })).toHaveAttribute(
            "aria-current",
            "true",
          );
          await expect(photo).not.toHaveAttribute("src", cover ?? "");
          expect(await mobile.evaluate(() => window.scrollX)).toBe(0);
          expect(
            await mobile.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
          ).toBe(true);
        } finally {
          await context.close();
        }
      });
    }
  } finally {
    if (productId) expect((await api(page, "DELETE", `/products/${productId}`)).ok()).toBe(true);
    expect((await api(page, "DELETE", `/categories/${categoryId}`)).ok()).toBe(true);
  }
});

/** The product names in the order the grid shows them. */
const cardNames = (grid: Locator) => grid.locator("article h2").allTextContents();

test("Arabic category lists its own and its child's products and Load more keeps the place", async ({
  browser,
  page,
}) => {
  test.slow();
  await signIn(page);
  const run = Date.now().toString(36);
  const parentId = await makeCategory(page, "عبايات للتجربة", `Test abayas ${run}`, false);
  const childId = await makeCategory(page, "عبايات سوداء", `Black abayas ${run}`, false, parentId);
  const products: number[] = [];
  /** The order the page must show: the parent's own 30 products, then the child's 20. */
  const names: string[] = [];

  try {
    for (const [categoryId, count, label] of [
      [parentId, 30, "عباية"],
      [childId, 20, "عباية سوداء"],
    ] as const) {
      for (let i = 1; i <= count; i++) {
        const ar = `${label} ${i}`;
        products.push(
          await makeProduct(
            page,
            categoryId,
            { ar, en: `${label === "عباية" ? "Abaya" : "Black abaya"} ${run} ${i}` },
            { stock: 8, picture: true, publish: true },
          ),
        );
        names.push(ar);
      }
    }
    const parent = await read<CategoryView>(page, `/categories/${parentId}`);
    const child = await read<CategoryView>(page, `/categories/${childId}`);
    const path = `${storefront}/ar/c/${parent.slug}`;
    const grid = page.getByRole("list", { name: "القطع" });
    const more = page.getByRole("link", { name: "عرض المزيد" });

    await test.step("the first 24 in the dashboard's order", async () => {
      await inStore(page, path, async () => {
        await expect(grid.getByRole("article")).toHaveCount(24, { timeout: 2000 });
      });
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("عبايات للتجربة");
      await expect(page.getByText("٥٠ قطعة")).toBeVisible();
      expect(await cardNames(grid)).toEqual(names.slice(0, 24));
      await expect(more).toHaveAttribute("href", `/ar/c/${parent.slug}?page=2`);
    });

    await test.step("Load more appends the next 24 in place and puts page 2 in the address", async () => {
      await page.evaluate(() => {
        const state = window as unknown as { shifted: number };
        state.shifted = 0;
        new PerformanceObserver((list) => {
          for (const entry of list.getEntries() as (PerformanceEntry & {
            value: number;
            hadRecentInput: boolean;
          })[])
            if (!entry.hadRecentInput) state.shifted += entry.value;
        }).observe({ type: "layout-shift" });
      });
      await more.scrollIntoViewIfNeeded();
      const before = await page.evaluate(() => window.scrollY);
      await more.click();
      await expect(grid.getByRole("article")).toHaveCount(48);
      await expect(page).toHaveURL(`${path}?page=2`);
      expect(await cardNames(grid)).toEqual(names.slice(0, 48));
      expect(Math.abs((await page.evaluate(() => window.scrollY)) - before)).toBeLessThan(2);
      expect(await page.evaluate(() => (window as unknown as { shifted: number }).shifted)).toBe(0);
      await expect(more).toHaveAttribute("href", `/ar/c/${parent.slug}?page=3`);
    });

    await test.step("reload and back bring the same 48 cards at the same place", async () => {
      await grid.getByRole("article").nth(40).scrollIntoViewIfNeeded();
      const place = await page.evaluate(() => window.scrollY);
      await page.reload();
      await expect(grid.getByRole("article")).toHaveCount(48);
      await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(place - 100);
      expect(await page.evaluate(() => window.scrollY)).toBeLessThan(place + 100);

      await page.evaluate(() => window.scrollTo(0, 0));
      await page
        .getByRole("navigation", { name: /مسار/ })
        .getByRole("link", { name: "الرئيسية" })
        .click();
      await expect(page).toHaveURL(`${storefront}/ar`);
      await page.goBack();
      await expect(page).toHaveURL(`${path}?page=2`);
      await expect(grid.getByRole("article")).toHaveCount(48);
      await page.goForward();
      await expect(page).toHaveURL(`${storefront}/ar`);
      await page.goBack();
      await expect(grid.getByRole("article")).toHaveCount(48);
    });

    await test.step("the child's chip leads to the child's own products", async () => {
      const chips = page.getByRole("navigation", { name: "أقسام عبايات للتجربة" });
      await expect(chips.getByRole("link", { name: "الكل" })).toHaveAttribute(
        "aria-current",
        "page",
      );
      await chips.getByRole("link", { name: "عبايات سوداء" }).click();
      await expect(page).toHaveURL(`${storefront}/ar/c/${child.slug}`);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("عبايات سوداء");
      await expect(grid.getByRole("article")).toHaveCount(20);
      expect(await cardNames(grid)).toEqual(names.slice(30));
      await expect(page.getByRole("link", { name: "عرض المزيد" })).toHaveCount(0);
    });

    await test.step("an unknown category shows the not-found page with the categories", async () => {
      const answer = await page.goto(`${storefront}/ar/c/no-such-${run}`);
      expect(answer?.status()).toBe(404);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("القسم ده مش موجود");
      await expect(
        page.getByRole("navigation", { name: "أقسام دار خديجة" }).getByRole("link").first(),
      ).toBeVisible();
    });

    await test.step("on a phone, nothing scrolls sideways", async () => {
      const context = await browser.newContext({ ...devices["Pixel 7"], colorScheme: "light" });
      try {
        const mobile = await context.newPage();
        await mobile.goto(path);
        await expect(mobile.getByRole("list", { name: "القطع" }).getByRole("article")).toHaveCount(
          24,
        );
        await mobile.getByRole("link", { name: "عرض المزيد" }).click();
        await expect(mobile.getByRole("list", { name: "القطع" }).getByRole("article")).toHaveCount(
          48,
        );
        await expect(mobile).toHaveURL(`${path}?page=2`);
        expect(await mobile.evaluate(() => window.scrollX)).toBe(0);
        expect(
          await mobile.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
        ).toBe(true);
      } finally {
        await context.close();
      }
    });

    await test.step("without JavaScript, Load more opens the next page with every earlier card", async () => {
      const context = await browser.newContext({ javaScriptEnabled: false });
      try {
        const plain = await context.newPage();
        const list = plain.getByRole("list", { name: "القطع" });
        await plain.goto(path);
        await expect(list.getByRole("article")).toHaveCount(24);
        await plain.getByRole("link", { name: "عرض المزيد" }).click();
        await expect(plain).toHaveURL(`${path}?page=2`);
        await expect(list.getByRole("article")).toHaveCount(48);
        await plain.getByRole("link", { name: "عرض المزيد" }).click();
        await expect(plain).toHaveURL(`${path}?page=3`);
        expect(await cardNames(list)).toEqual(names);
        await expect(plain.getByRole("link", { name: "عرض المزيد" })).toHaveCount(0);
      } finally {
        await context.close();
      }
    });

    await test.step("an old address leads to the new one with its query", async () => {
      const renamed = `test-abayas-${run}-renamed`;
      // The edit drawer's body is the category without its id and place.
      const body = Object.fromEntries(
        Object.entries(parent).filter(([key]) => key !== "id" && key !== "displayOrder"),
      );
      const saved = await api(page, "PUT", `/categories/${parentId}`, { ...body, slug: renamed });
      expect(saved.ok(), await saved.text()).toBe(true);
      await inStore(page, `${path}?page=2`, async () => {
        await expect(page).toHaveURL(`${storefront}/ar/c/${renamed}?page=2`, { timeout: 2000 });
      });
      await expect(grid.getByRole("article")).toHaveCount(48);
    });
  } finally {
    for (const id of products)
      expect((await api(page, "DELETE", `/products/${id}`)).ok()).toBe(true);
    expect((await api(page, "DELETE", `/categories/${childId}`)).ok()).toBe(true);
    expect((await api(page, "DELETE", `/categories/${parentId}`)).ok()).toBe(true);
  }
});

test("category cards keep favourites and add available variants to the bag", async ({
  browser,
  page,
}) => {
  test.slow();
  await signIn(page);
  const run = Date.now().toString(36);
  const categoryId = await makeCategory(
    page,
    "فساتين للإضافة السريعة",
    `Quick add dresses ${run}`,
    false,
  );
  const ids: number[] = [];
  try {
    const simple = await makeProduct(
      page,
      categoryId,
      { ar: "فستان بدون مقاس", en: `One size ${run}` },
      { stock: 5, picture: true, publish: true },
    );
    ids.push(simple);
    const sized = await makeProduct(
      page,
      categoryId,
      { ar: "فستان بمقاسات", en: `Sizes ${run}` },
      { stock: 0, picture: true },
    );
    ids.push(sized);

    const { rowVersion } = await read<components["schemas"]["ProductView"]>(
      page,
      `/products/${sized}`,
    );
    const sizes = await read<{ id: number; code: string; isActive: boolean }[]>(
      page,
      "/lookups/sizes",
    );
    const small = sizes.find((size) => size.code === "S" && size.isActive);
    const medium = sizes.find((size) => size.code === "M" && size.isActive);
    if (!small || !medium) throw new Error("The fixture needs the S and M sizes");
    const saved = await api(page, "PUT", `/products/${sized}/variants`, {
      rowVersion,
      colorIds: [],
      sizeIds: [small.id, medium.id],
      rows: [
        { colorId: null, sizeId: small.id, sku: null, stockQuantity: 3, isActive: true },
        { colorId: null, sizeId: medium.id, sku: null, stockQuantity: 0, isActive: true },
      ],
    });
    expect(saved.ok(), await saved.text()).toBe(true);
    const published = await api(page, "POST", `/products/${sized}/publish`);
    expect(published.ok(), await published.text()).toBe(true);
    const { slug } = await read<CategoryView>(page, `/categories/${categoryId}`);

    for (const [device, reducedMotion] of [
      ["Desktop Chrome", "no-preference"],
      ["Pixel 7", "reduce"],
    ] as const) {
      await test.step(device, async () => {
        const context = await browser.newContext({
          ...devices[device],
          colorScheme: "light",
          reducedMotion,
        });
        try {
          const store = await context.newPage();
          await store.goto(`${storefront}/ar/c/${slug}`);
          const card = (name: string) =>
            store
              .getByRole("article")
              .filter({ has: store.getByRole("link", { name, exact: true }) });
          const plain = card("فستان بدون مقاس");
          const choice = card("فستان بمقاسات");
          const heart = plain.getByRole("button", { name: /فستان بدون مقاس/ });
          await heart.click();
          await expect(heart).toHaveAttribute("aria-pressed", "true");
          await store.reload();
          await expect(heart).toHaveAttribute("aria-pressed", "true");

          if (device === "Desktop Chrome") await plain.hover();
          await plain.getByRole("button", { name: "أضيفي إلى الحقيبة" }).click();
          await expect(store.getByRole("link", { name: "الحقيبة ١" })).toBeVisible();
          if (reducedMotion === "reduce") {
            await expect(store.locator("[data-cart-flight]")).toHaveCount(0);
          } else {
            await expect(store.locator("[data-cart-flight]")).toBeVisible();
          }

          if (device === "Desktop Chrome") await choice.hover();
          await choice.getByRole("button", { name: "أضيفي إلى الحقيبة" }).click();
          const sheet = store.getByRole("dialog", { name: "اختاري الخيارات" });
          await expect(sheet.getByRole("radio", { name: /M/ })).toBeDisabled();
          await expect(sheet.getByRole("button", { name: "أضيفي", exact: true })).toBeDisabled();
          await sheet.getByRole("radio", { name: "S", exact: true }).check();
          await sheet.getByRole("button", { name: "أضيفي", exact: true }).click();
          await expect(store.getByRole("link", { name: "الحقيبة ٢" })).toBeVisible();
          await expect(sheet).toBeHidden();
        } finally {
          await context.close();
        }
      });
    }
  } finally {
    for (const id of ids) expect((await api(page, "DELETE", `/products/${id}`)).ok()).toBe(true);
    expect((await api(page, "DELETE", `/categories/${categoryId}`)).ok()).toBe(true);
  }
});

/** The address's query as a plain object, whatever order nuqs wrote it in. */
const queryOf = (page: Page) => Object.fromEntries(new URL(page.url()).searchParams);

test("sort and quick chips stay in the address, Load more keeps them and back restores the list", async ({
  page,
}) => {
  test.slow();
  await signIn(page);
  const run = Date.now().toString(36);
  const categoryId = await makeCategory(page, "فساتين للترتيب", `Sorted dresses ${run}`, false);
  const products: number[] = [];
  /** In the dashboard's order. Each costs less than the one before, and all but the last four are on sale. */
  const names: string[] = [];

  try {
    for (let i = 1; i <= 30; i++) {
      const price = 2000 - i * 10;
      products.push(
        await makeProduct(
          page,
          categoryId,
          { ar: `فستان ${i}`, en: `Sorted dress ${run} ${i}` },
          {
            stock: 8,
            picture: true,
            publish: true,
            price,
            compareAtPrice: i <= 26 ? price + 200 : null,
          },
        ),
      );
      names.push(`فستان ${i}`);
    }
    // The cheapest of all, on sale, but sold out: last under every sort.
    products.push(
      await makeProduct(
        page,
        categoryId,
        { ar: "فستان نفد", en: `Sorted dress ${run} sold out` },
        { stock: 0, picture: true, publish: true, price: 100, compareAtPrice: 300 },
      ),
    );
    const category = await read<CategoryView>(page, `/categories/${categoryId}`);
    const path = `${storefront}/ar/c/${category.slug}`;
    const grid = page.getByRole("list", { name: "القطع" });
    const sort = page.getByRole("combobox", { name: "ترتيب حسب" });
    const onSale = page
      .getByRole("group", { name: "تصفية سريعة" })
      .getByRole("button", { name: "تخفيضات" });
    const cheapestFirst = [...names].reverse();

    await test.step("the dashboard's order by default", async () => {
      await inStore(page, path, async () => {
        await expect(page.getByText("٣١ قطعة")).toBeVisible({ timeout: 2000 });
      });
      await expect(sort).toHaveValue("recommended");
      expect(await cardNames(grid)).toEqual(names.slice(0, 24));
    });

    await test.step("price low to high puts the sold-out piece last and is in the address", async () => {
      // As a shopper's own click or key would, which also focuses the select.
      await sort.focus();
      await sort.selectOption("price_asc");
      await expect(page).toHaveURL(`${path}?sort=price_asc`);
      await expect(grid.locator("article h2").first()).toHaveText("فستان 30");
      expect(await cardNames(grid)).toEqual(cheapestFirst.slice(0, 24));
      await expect(sort).toBeFocused();
    });

    await test.step("On sale narrows the list and keeps the sort", async () => {
      await onSale.click();
      await expect(onSale).toHaveAttribute("aria-pressed", "true");
      await expect(page.getByText("٢٧ قطعة")).toBeVisible();
      await expect(onSale).toBeFocused();
      expect(queryOf(page)).toEqual({ sort: "price_asc", onSale: "true" });
      await expect(grid.locator("article h2").first()).toHaveText("فستان 26");
      await expect(page.getByRole("link", { name: "عرض المزيد" })).toHaveAttribute(
        "href",
        `/ar/c/${category.slug}?sort=price_asc&onSale=true&page=2`,
      );
    });

    await test.step("Load more keeps the sort and the chip", async () => {
      await page.getByRole("link", { name: "عرض المزيد" }).click();
      await expect(grid.getByRole("article")).toHaveCount(27);
      expect(queryOf(page)).toEqual({ sort: "price_asc", onSale: "true", page: "2" });
      expect(await cardNames(grid)).toEqual([...cheapestFirst.slice(4), "فستان نفد"]);
    });

    await test.step("back brings the list from before the chip, then from before the sort", async () => {
      await page.goBack();
      await expect(page).toHaveURL(`${path}?sort=price_asc`);
      await expect(onSale).toHaveAttribute("aria-pressed", "false");
      await expect(page.getByText("٣١ قطعة")).toBeVisible();
      await expect(grid.locator("article h2").first()).toHaveText("فستان 30");

      await page.goBack();
      await expect(page).toHaveURL(path);
      await expect(sort).toHaveValue("recommended");
      await expect(grid.locator("article h2").first()).toHaveText("فستان 1");
    });

    await test.step("an address with the sort and chip draws the same list on the server", async () => {
      await page.goto(`${path}?onSale=true&sort=price_asc&page=2`);
      await expect(grid.getByRole("article")).toHaveCount(27);
      await expect(onSale).toHaveAttribute("aria-pressed", "true");
      await expect(sort).toHaveValue("price_asc");
      await expect(grid.locator("article h2").last()).toHaveText("فستان نفد");
    });
  } finally {
    for (const id of products)
      expect((await api(page, "DELETE", `/products/${id}`)).ok()).toBe(true);
    expect((await api(page, "DELETE", `/categories/${categoryId}`)).ok()).toBe(true);
  }
});
