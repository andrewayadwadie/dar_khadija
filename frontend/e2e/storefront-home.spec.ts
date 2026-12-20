import { expect, type Locator, test } from "@playwright/test";
import type { components } from "../packages/api-client/src/schema";
import { api, makeCategory, makeProduct, read } from "./support/catalog";
import { dashboardUrl, signIn } from "./support/dashboard";
import { inStore } from "./support/storefront";

type Category = components["schemas"]["CategoryNode"];

test.use({ baseURL: dashboardUrl });

async function checkMobileRow(list: Locator) {
  await list.scrollIntoViewIfNeeded();
  const cards = list.getByRole("listitem");
  await expect(cards).toHaveCount(4);
  await expect(list).toHaveCSS("scroll-snap-type", "x mandatory");
  await expect(cards.first()).toHaveCSS("scroll-snap-align", "start");
  const visible = await list.evaluate((row) => {
    const card = row.children[0] as HTMLElement;
    return (row.clientWidth - 2 * parseFloat(getComputedStyle(row).columnGap)) / card.offsetWidth;
  });
  expect(visible).toBeCloseTo(2.2, 1);

  // Scroll partway past the midpoint. The next card should settle at the RTL start edge.
  const step = await list.evaluate((row) => {
    const width =
      (row.children[0] as HTMLElement).offsetWidth + parseFloat(getComputedStyle(row).columnGap);
    row.scrollBy({ left: -width * 0.7, behavior: "instant" });
    return width;
  });
  await expect
    .poll(() =>
      list.evaluate((row, distance) => Math.abs(Math.abs(row.scrollLeft) - distance), step),
    )
    .toBeLessThan(2);
}

test("Arabic tiles and rows follow a new category order on mobile and desktop", async ({
  page,
}) => {
  test.slow();
  await signIn(page);
  const run = Date.now().toString(36);
  const categories: number[] = [];
  const products: number[] = [];
  try {
    for (const [name, english, count] of [
      ["عبايات", "Abayas", 1],
      ["فساتين السهرة والمناسبات الخاصة", "Evening dresses", 4],
      ["حقائب", "Bags", 1],
    ] as const) {
      const id = await makeCategory(page, name, `${english} ${run}`, true);
      categories.push(id);
      for (let i = 1; i <= count; i++) {
        products.push(
          await makeProduct(
            page,
            id,
            { ar: `قطعة ${i}`, en: `${english} ${run} item ${i}` },
            {
              stock: 8,
              picture: true,
              publish: true,
            },
          ),
        );
      }
    }
    const tree = await read<Category[]>(page, "/categories");
    const added = tree.filter((node) => categories.includes(node.id));
    const [a, b, c] = added;
    if (!a || !b || !c) throw new Error("Missing new categories");
    const order = [b, a, c];
    // Preserve every existing branch and its order. Only the new siblings swap places.
    const updated = [...tree.filter((node) => !categories.includes(node.id)), ...order];
    const response = await api(
      page,
      "PUT",
      "/categories/order",
      updated.flatMap((node, index) => [
        { id: node.id, parentId: null, displayOrder: index + 1 },
        ...node.children.map((child, at) => ({
          id: child.id,
          parentId: node.id,
          displayOrder: at + 1,
        })),
      ]),
    );
    expect(response.ok(), await response.text()).toBe(true);

    for (const width of [390, 1440]) {
      await test.step(`Arabic at ${width}px`, async () => {
        await page.setViewportSize({ width, height: 844 });
        const main = page.getByRole("main");
        const firstPath = `/ar/c/${b.slug}`;
        const paths = order.map((node) => `/ar/c/${node.slug}`);
        const targets = paths.map((href) => `a[href="${href}"]`).join(",");
        const tiles = main.locator("li").locator(targets);
        const titles = main.locator("h2").locator(targets);
        await inStore(page, "http://localhost:3000/ar", async () => {
          await expect(titles).toHaveText(
            order.map((node) => node.nameAr),
            { timeout: 2000 },
          );
        });
        await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
        await expect(tiles).toHaveCount(3);
        expect(
          await tiles.evaluateAll((links) => links.map((link) => link.getAttribute("href"))),
        ).toEqual(paths);
        const row = main
          .locator("section")
          .filter({ has: page.locator(`h2 a[href="${firstPath}"]`) });
        const list = row.getByRole("list");
        await expect(list.getByRole("article")).toHaveCount(4);
        if (width === 390) {
          await page.evaluate(() => document.fonts.ready);
          const lines = await row
            .locator("h2")
            .evaluate(
              (heading) => heading.clientHeight / parseFloat(getComputedStyle(heading).lineHeight),
            );
          expect(lines).toBeCloseTo(2, 1);
          await checkMobileRow(list);
        } else {
          await expect
            .poll(() =>
              list.evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(" ").length),
            )
            .toBe(4);
          expect(await list.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
        }
        expect(
          await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
        ).toBe(true);
        const all = row.getByRole("link", { name: `عرضي الكل ${b.nameAr}` });
        await expect(all).toHaveAttribute("href", firstPath);
        await all.click();
        await expect(page).toHaveURL(`http://localhost:3000${firstPath}`);
      });
    }
  } finally {
    for (const id of products)
      expect((await api(page, "DELETE", `/products/${id}`)).ok()).toBe(true);
    for (const id of categories)
      expect((await api(page, "DELETE", `/categories/${id}`)).ok()).toBe(true);
  }
});
