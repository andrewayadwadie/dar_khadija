import AxeBuilder from "@axe-core/playwright";
import { devices, expect, type Locator, type Page, test } from "@playwright/test";
import type { components } from "../packages/api-client/src/schema";
import { addProductPicture, api, makeCategory, makeProduct, read } from "./support/catalog";
import { dashboardUrl, signIn } from "./support/dashboard";
import { inStore } from "./support/storefront";

const storefront = process.env.A11Y_STOREFRONT_URL ?? "http://localhost:3000";
const widths = [320, 390, 768, 1024, 1280, 1440];
const pathToProduct = "main a[href*='/p/']";
const categories: number[] = [];
const products: number[] = [];
const sizedName = { ar: "فستان كتان بمقاسين", en: "Linen dress in two sizes" };
let categorySlug = "";

test.use({ baseURL: dashboardUrl, reducedMotion: "reduce" });

test.beforeAll(async ({ browser }) => {
  const page = await browser.newPage({ baseURL: dashboardUrl });
  try {
    await signIn(page);
    const run = Date.now().toString(36);
    const parent = await makeCategory(
      page,
      "فساتين السهرة والمناسبات الخاصة",
      `Occasion dresses ${run}`,
      true,
    );
    categories.push(parent);
    categories.push(await makeCategory(page, "فساتين طويلة", `Long dresses ${run}`, false, parent));
    for (let index = 1; index <= 4; index++) {
      const id = await makeProduct(
        page,
        parent,
        { ar: `فستان سهرة من الساتان ${index}`, en: `Satin evening dress ${run} ${index}` },
        { stock: index, picture: true, publish: true },
      );
      products.push(id);
      expect(
        (await api(page, "PATCH", `/products/${id}/best-seller`, { isBestSeller: true })).ok(),
      ).toBe(true);
    }
    categorySlug = (
      await read<components["schemas"]["CategoryView"]>(page, `/categories/${parent}`)
    ).slug;

    // Two pictures give the card its dots; two sizes make quick add open the picker.
    const sized = await makeProduct(
      page,
      parent,
      { ar: sizedName.ar, en: `${sizedName.en} ${run}` },
      { stock: 0, picture: true },
    );
    products.push(sized);
    await addProductPicture(page, sized, [190, 150, 160]);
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
        { colorId: null, sizeId: medium.id, sku: null, stockQuantity: 2, isActive: true },
      ],
    });
    expect(saved.ok(), await saved.text()).toBe(true);
    const published = await api(page, "POST", `/products/${sized}/publish`);
    expect(published.ok(), await published.text()).toBe(true);
  } finally {
    await page.close();
  }
});

test.afterAll(async ({ browser }) => {
  if (!categories.length) return;
  const page = await browser.newPage({ baseURL: dashboardUrl });
  try {
    await signIn(page);
    for (const id of products.splice(0)) {
      const response = await api(page, "DELETE", `/products/${id}`);
      expect([204, 404]).toContain(response.status());
    }
    for (const id of categories.splice(0).reverse()) {
      const response = await api(page, "DELETE", `/categories/${id}`);
      expect([204, 404]).toContain(response.status());
    }
  } finally {
    await page.close();
  }
});

async function checkKeyboard(page: Page, productCount: number) {
  await page.keyboard.press("Tab");
  await expect(page.locator('a[href="#content"]')).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("main")).toBeFocused();

  // Native focus scrolling must bring each control into view after skipping the header.
  const visited = new Set<string>();
  let reachedFooter = false;
  for (let index = 0; index < 250; index++) {
    await page.keyboard.press("Tab");
    const focused = await page.evaluate(() => {
      const element = document.activeElement as HTMLElement;
      const rect = element.getBoundingClientRect();
      const header = document.querySelector("[data-scroll]")?.firstElementChild;
      const row = element.closest("ul.overflow-x-auto")?.getBoundingClientRect();
      return {
        product: element.matches("main a[href*='/p/']") ? element.getAttribute("href") : null,
        footer: Boolean(element.closest("footer")),
        label: element.getAttribute("aria-label") ?? element.textContent?.trim(),
        box: [rect.top, rect.bottom, rect.left, rect.right],
        row: row ? [row.left, row.right] : null,
        header: header?.getBoundingClientRect().bottom,
        visible:
          rect.top >=
            (element.closest("[data-scroll]")
              ? 0
              : Math.max(0, header?.getBoundingClientRect().bottom ?? 0)) -
              1 &&
          rect.bottom <= innerHeight + 1 &&
          rect.left >= Math.max(0, row?.left ?? 0) - 1 &&
          rect.right <= Math.min(innerWidth, row?.right ?? innerWidth) + 1,
      };
    });
    expect(focused.visible, `Focus obscured: ${JSON.stringify(focused)}`).toBe(true);
    if (focused.product) visited.add(focused.product);
    if (focused.footer) {
      reachedFooter = true;
      break;
    }
  }
  expect(reachedFooter).toBe(true);
  expect(visited.size).toBe(productCount);
}

const sizedCard = (page: Page, locale: "ar" | "en") =>
  page.getByRole("article").filter({
    has: page.getByRole("link", { name: new RegExp(`^${sizedName[locale]}`) }),
  });

/** The card's tab stops in order: the active dot, the heart, quick add, then the name. */
async function checkCard(page: Page, card: Locator) {
  const dot = card.locator("button[aria-current]");
  await dot.focus();
  const stops = [dot];
  for (const next of [
    card.getByRole("button", { name: /مفضلة|favourites/ }),
    card.getByRole("button", { name: /^(أضيفي إلى الحقيبة|Add to bag)$/ }),
    card.getByRole("heading").getByRole("link"),
  ]) {
    await page.keyboard.press("Tab");
    await expect(next).toBeFocused();
    stops.push(next);
  }
  for (const stop of stops.reverse().slice(1)) {
    await page.keyboard.press("Shift+Tab");
    await expect(stop).toBeFocused();
  }
}

/** Opens the picker from the keyboard, walks its focus both ways, then closes it with Escape. */
async function checkPicker(page: Page, card: Locator) {
  const trigger = card.getByRole("button", { name: /^(أضيفي إلى الحقيبة|Add to bag)$/ });
  await trigger.focus();
  await page.keyboard.press("Enter");
  const picker = page.getByRole("dialog", { name: /^(اختاري الخيارات|Choose options)$/ });
  await expect(picker.getByRole("radio").first()).toBeVisible();
  // The desktop popover sits by the card at its content's width, never across the page.
  if (!(await picker.evaluate((element) => element.matches("dialog"))))
    expect((await picker.boundingBox())?.width).toBeLessThanOrEqual(440);
  await expect(picker.locator(":focus").or(picker.and(page.locator(":focus")))).toHaveCount(1);
  for (const key of ["Tab", "Shift+Tab"])
    for (let index = 0; index < 6; index++) {
      await page.keyboard.press(key);
      // A native modal dialog may hand Tab to the browser's own controls, never to the page behind.
      const inside = await picker.evaluate(
        (dialog) =>
          dialog.contains(document.activeElement) ||
          (dialog.matches("dialog") && document.activeElement === document.body),
      );
      expect(inside, `${key} ${index + 1} left the picker`).toBe(true);
      const outline = await page.evaluate(() => {
        const element = document.activeElement;
        if (!element || element === document.body || element.matches("[role=dialog], dialog"))
          return null;
        return getComputedStyle(element).outlineStyle;
      });
      expect(outline, `${key} ${index + 1} has no visible focus`).not.toBe("none");
    }
  expect(
    (await new AxeBuilder({ page }).include("[role=dialog], dialog").analyze()).violations,
  ).toEqual([]);
  await page.keyboard.press("Escape");
  await expect(picker).toBeHidden();
  await expect(trigger).toBeFocused();
}

for (const [locale, colorScheme] of [
  ["ar", "light"],
  ["en", "light"],
  ["ar", "dark"],
  ["en", "dark"],
] as const) {
  test(`${locale} ${colorScheme}: home, listings, cards and navigation stay accessible`, async ({
    page,
  }) => {
    test.slow();
    await page.emulateMedia({ colorScheme });
    for (const width of widths) {
      await test.step(`at ${width}px`, async () => {
        await page.setViewportSize({ width, height: 844 });
        for (const path of [
          `/${locale}`,
          `/${locale}/best-sellers`,
          `/${locale}/c/${categorySlug}`,
          `/${locale}/new`,
        ]) {
          await inStore(page, `${storefront}${path}`, async () => {
            expect(await page.locator(pathToProduct).count()).toBeGreaterThanOrEqual(4);
          });
          await expect(page.locator("html")).toHaveAttribute("data-theme", colorScheme);
          const overflow = await page.evaluate(
            () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
          );
          expect(overflow, path).toBe(0);
          const count = await page
            .locator(pathToProduct)
            .evaluateAll((links) => new Set(links.map((link) => link.getAttribute("href"))).size);
          await checkKeyboard(page, count);
          await page.getByRole("contentinfo").scrollIntoViewIfNeeded();
          await expect(
            page.locator("[data-reveal]").filter({ has: page.getByRole("contentinfo") }),
          ).toHaveCSS("opacity", "1");
          expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
        }

        await test.step("card and quick-add popover", async () => {
          await page.goto(`${storefront}/${locale}/c/${categorySlug}`);
          await checkCard(page, sizedCard(page, locale));
          await checkPicker(page, sizedCard(page, locale));
        });

        await page.goto(`${storefront}/${locale}`);
        const mobile = page.getByRole("button", { name: /^(القائمة|Menu)$/ });
        if (width < 1280) {
          await mobile.focus();
          await page.keyboard.press("Enter");
          const drawer = page.getByRole("dialog");
          await expect(drawer).toBeVisible();
          await expect(drawer.getByRole("link", { name: /^(بحث|Search)$/ })).toHaveAttribute(
            "href",
            `/${locale}/search`,
          );
          await page.keyboard.press("Tab");
          await expect(drawer.locator(":focus")).toHaveCount(1);
          expect((await new AxeBuilder({ page }).include("dialog").analyze()).violations).toEqual(
            [],
          );
          await page.keyboard.press("Escape");
          await expect(mobile).toBeFocused();
        } else {
          const toggle = page
            .getByRole("banner")
            .getByRole("button", { name: /^أقسام |^Subcategories of / })
            .first();
          await toggle.focus();
          await page.keyboard.press("Enter");
          await expect(toggle).toHaveAttribute("aria-expanded", "true");
          expect(
            (await new AxeBuilder({ page }).include("[data-scroll]").analyze()).violations,
          ).toEqual([]);
          await page.keyboard.press("Escape");
          await expect(toggle).toBeFocused();
          await expect(toggle).toHaveAttribute("aria-expanded", "false");
        }
      });
    }
  });
}

for (const [locale, colorScheme] of [
  ["ar", "light"],
  ["en", "dark"],
] as const) {
  test(`${locale} ${colorScheme}: the quick-add sheet on a phone keeps focus and gives it back`, async ({
    browser,
  }) => {
    const context = await browser.newContext({
      ...devices["Pixel 7"],
      colorScheme,
      reducedMotion: "reduce",
    });
    try {
      const page = await context.newPage();
      for (const width of [320, 390]) {
        await page.setViewportSize({ width, height: 844 });
        await page.goto(`${storefront}/${locale}/c/${categorySlug}`);
        await expect(page.locator("html")).toHaveAttribute("data-theme", colorScheme);
        expect(
          await page.evaluate(
            () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
          ),
        ).toBe(0);
        await checkPicker(page, sizedCard(page, locale));
      }
    } finally {
      await context.close();
    }
  });
}
