import { expect, type Page, test } from "@playwright/test";
import { api, makeCategory, makeProduct } from "./support/catalog";
import { dashboardUrl, signIn } from "./support/dashboard";
import { inStore } from "./support/storefront";

/** docs/03-design-system.md §8 on the home page, with a shelf of its own so every kind of section is there. */
test.use({ baseURL: dashboardUrl });

const home = `${process.env.SHELL_STOREFRONT_URL ?? "http://localhost:3000"}/ar`;
const shelf = "فساتين السهرة والمناسبات الخاصة";

declare global {
  interface Window {
    shifts: { value: number; nodes: string[] }[];
  }
}

/** Counts every layout shift the page makes, from its first paint. */
async function watchShifts(page: Page) {
  await page.addInitScript(() => {
    window.shifts = [];
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries() as (PerformanceEntry & {
        value: number;
        hadRecentInput: boolean;
        sources?: { node?: Node | null }[];
      })[]) {
        if (entry.hadRecentInput) continue;
        const nodes = (entry.sources ?? []).map(({ node }) =>
          node instanceof Element ? `${node.tagName}.${node.className}` : String(node?.nodeName),
        );
        window.shifts.push({ value: entry.value, nodes });
      }
    }).observe({ type: "layout-shift", buffered: true });
  });
}

/**
 * Scrolls from the top to the bottom a third of a screen at a time, as she would, and gives back
 * the parts that were hidden again after they had once been shown.
 */
function scrollThrough(page: Page) {
  return page.evaluate(async () => {
    const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));
    const shown = new Set<Element>();
    const hiddenAgain = new Set<string>();
    window.scrollTo({ top: 0, behavior: "instant" });
    for (let top = 0; top <= document.documentElement.scrollHeight; top += innerHeight / 3) {
      window.scrollTo({ top, behavior: "instant" });
      await pause(150);
      for (const part of document.querySelectorAll("main [data-reveal]")) {
        const opacity = Number(getComputedStyle(part).opacity);
        if (opacity === 1) shown.add(part);
        else if (shown.has(part)) hiddenAgain.add(part.textContent?.slice(0, 40) ?? "");
      }
    }
    await pause(1000);
    return [...hiddenAgain];
  });
}

/** What still moves, or stays moved, once she has scrolled through the page. */
function movement(page: Page) {
  return page.evaluate(() => {
    const parts = document.querySelectorAll(
      "main section, main [data-reveal], [data-parallax], [data-flutter]",
    );
    const moved = [...parts].flatMap((part) => {
      const style = getComputedStyle(part);
      const values = [style.transform, style.translate, style.scale, style.rotate, style.clipPath];
      return values.every((value) => value === "none" || value === "")
        ? []
        : [`${part.tagName}: ${values.join(" ")}`];
    });
    const loops = document
      .getAnimations()
      .filter((a) => a.playState === "running" && a.effect?.getTiming().iterations === Infinity)
      .map((a) => (a as CSSAnimation).animationName ?? "animation");
    return { moved, loops };
  });
}

test("the home page moves once, shifts nothing and stays still on request", async ({
  page,
  browser,
}) => {
  test.slow();
  await signIn(page);
  const run = Date.now().toString(36);
  const category = await makeCategory(page, shelf, `Evening dresses ${run}`, true);
  const products: number[] = [];
  try {
    for (let i = 1; i <= 4; i++) {
      products.push(
        await makeProduct(
          page,
          category,
          { ar: `فستان سهرة ${i}`, en: `Evening dress ${run} ${i}` },
          { stock: 5, picture: true, publish: true },
        ),
      );
    }
    const main = page.getByRole("main");
    await inStore(page, home, async () => {
      await expect(main.locator("h2").filter({ hasText: shelf })).toHaveCount(1, {
        timeout: 2000,
      });
    });

    for (const width of [390, 1440]) {
      await test.step(`Arabic at ${width}px`, async () => {
        const context = await browser.newContext({
          viewport: { width, height: 844 },
          locale: "ar-EG",
        });
        const shop = await context.newPage();
        await watchShifts(shop);
        await shop.goto(home);
        await expect(shop.locator("h1")).toBeVisible();
        await shop.evaluate(() => document.fonts.ready);

        // Every section has played once it has been seen, and never plays again.
        expect(await scrollThrough(shop)).toEqual([]);
        const hidden = await shop.evaluate(
          () =>
            [...document.querySelectorAll("main [data-reveal]")].filter(
              (part) => getComputedStyle(part).opacity !== "1",
            ).length,
        );
        expect(hidden).toBe(0);
        expect(await scrollThrough(shop)).toEqual([]);

        const shifts = await shop.evaluate(() => window.shifts);
        expect(shifts, JSON.stringify(shifts)).toEqual([]);

        // Titles and body text come apart into whole words only.
        const split = await shop.evaluate(() =>
          [...document.querySelectorAll("main :is(h1, h2, h3, p, span):has(> [data-reveal])")]
            .map((text) => ({
              words: [...text.querySelectorAll(":scope > [data-reveal]")].map(
                (word) => word.textContent ?? "",
              ),
              text: (text.textContent ?? "").trim().split(/\s+/),
            }))
            .filter(({ words, text }) => words.join(" ") !== text.join(" ")),
        );
        expect(split).toEqual([]);
        // The shelf's title is revealed word by word, each word whole.
        await expect(
          shop.locator("main h2 [data-reveal]").filter({ hasText: /^السهرة$/ }),
        ).toHaveCount(1);

        // The logo rests while it is off screen.
        const flutter = shop.locator("[data-flutter]");
        if (await flutter.count()) await expect(flutter).toHaveAttribute("data-flutter", "paused");
        await context.close();
      });
    }

    await test.step("with reduced motion", async () => {
      const context = await browser.newContext({
        viewport: { width: 390, height: 844 },
        reducedMotion: "reduce",
      });
      const shop = await context.newPage();
      await shop.goto(home);
      await expect(shop.locator("h1")).toBeVisible();
      expect(await movement(shop)).toEqual({ moved: [], loops: [] });
      expect(await scrollThrough(shop)).toEqual([]);
      expect(await movement(shop)).toEqual({ moved: [], loops: [] });
      await shop.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
      expect(await movement(shop)).toEqual({ moved: [], loops: [] });
      await context.close();
    });

    await test.step("without JavaScript", async () => {
      const context = await browser.newContext({ javaScriptEnabled: false });
      const shop = await context.newPage();
      await shop.goto(home);
      const sections = shop.getByRole("main").locator("section");
      expect(await sections.count()).toBeGreaterThan(1);
      for (const section of await sections.all()) await expect(section).toBeVisible();
      await expect(shop.locator("main h2").filter({ hasText: shelf })).toBeVisible();
      const hidden = await shop.evaluate(
        () =>
          [...document.querySelectorAll("main [data-reveal]")].filter(
            (part) => getComputedStyle(part).opacity !== "1",
          ).length,
      );
      expect(hidden).toBe(0);
      await context.close();
    });
  } finally {
    for (const id of products)
      expect((await api(page, "DELETE", `/products/${id}`)).ok()).toBe(true);
    expect((await api(page, "DELETE", `/categories/${category}`)).ok()).toBe(true);
  }
});
