import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import { api, makeCategory, makeProduct } from "./support/catalog";
import { dashboardUrl, signIn } from "./support/dashboard";
import { inStore } from "./support/storefront";

const storefront = process.env.A11Y_STOREFRONT_URL ?? "http://localhost:3000";
const widths = [320, 390, 768, 1024, 1280, 1440];
const pathToProduct = "main a[href*='/p/']";
const categories: number[] = [];
const products: number[] = [];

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

for (const [locale, colorScheme] of [
  ["ar", "light"],
  ["en", "light"],
  ["ar", "dark"],
  ["en", "dark"],
] as const) {
  test(`${locale} ${colorScheme}: home, best sellers and navigation stay accessible`, async ({
    page,
  }) => {
    test.slow();
    await page.emulateMedia({ colorScheme });
    for (const width of widths) {
      await test.step(`at ${width}px`, async () => {
        await page.setViewportSize({ width, height: 844 });
        for (const path of [`/${locale}`, `/${locale}/best-sellers`]) {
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
