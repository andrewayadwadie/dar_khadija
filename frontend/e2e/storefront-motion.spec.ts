import { expect, type Locator, type Page, test } from "@playwright/test";
import type { components } from "../packages/api-client/src/schema";
import { api, makeCategory, makeProduct, read } from "./support/catalog";
import { fillIn, received } from "./support/contact";
import { putCode } from "./support/coupons";
import { CODE, newPhone, registerCustomer } from "./support/customer";
import { dashboardUrl, signIn } from "./support/dashboard";
import { fillBag, openShop, orderBag, type Piece, saveAddress } from "./support/orders";
import { deliverToTwo } from "./support/shipping";
import { inStore } from "./support/storefront";
import { replaceTurnstile } from "./support/turnstile";

/**
 * docs/03-design-system.md §8: the home page, with a shelf of its own so every kind of section is there, and
 * the search and filters of 008.
 */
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

/** Every animation or transition that starts in this part of the page from now on, by what it changes. */
async function watchMoves(page: Page) {
  await page.evaluate(() => {
    const moves: string[] = [];
    (window as unknown as { moves: string[] }).moves = moves;
    document.addEventListener(
      "transitionrun",
      ({ target, propertyName }) => {
        if (!(target instanceof Element)) return;
        let part;
        if (target.closest("[role=option]")) part = "row";
        else if (target.matches("dialog")) part = "panel";
        else if (target.matches("dl > div, div[data-coupon-focus]")) part = "line";
        if (part) moves.push(`${part}: ${propertyName}`);
      },
      true,
    );
  });
}

const movesOf = (page: Page) =>
  page.evaluate(() => {
    const all = (window as unknown as { moves: string[] }).moves;
    return [...new Set(all.splice(0))];
  });

/** Presses until the header's code is there to hear it, then waits for the first rows. */
async function openOverlay(page: Page): Promise<Locator> {
  const overlay = page.getByRole("dialog", { name: "البحث في المتجر" });
  await expect(async () => {
    await page.keyboard.press("/");
    await expect(overlay.getByRole("combobox")).toBeFocused({ timeout: 1000 });
  }).toPass();
  await expect(overlay.getByRole("option").first()).toBeVisible();
  // Longer than the last row's delay and fade.
  await page.waitForTimeout(800);
  await expect(overlay.getByRole("option").last()).toHaveCSS("opacity", "1");
  return overlay;
}

test("search and filters move once, only fade on request, and shift nothing", async ({
  page,
  browser,
}) => {
  test.slow();
  await signIn(page);
  const run = Date.now().toString(36);
  const category = await makeCategory(page, "قطع للحركة", `Moving pieces ${run}`, false);
  const products: number[] = [];
  try {
    for (let i = 1; i <= 3; i++) {
      products.push(
        await makeProduct(
          page,
          category,
          { ar: `فستان متحرك ${run} ${i}`, en: `Moving dress ${run} ${i}` },
          // Only the first is on sale.
          {
            stock: 5,
            picture: true,
            publish: true,
            price: 500 * i,
            compareAtPrice: i === 1 ? 900 : null,
          },
        ),
      );
    }
    const { slug } = await read<components["schemas"]["CategoryView"]>(
      page,
      `/categories/${category}`,
    );
    const listing = `${home}/c/${slug}`;
    const results = `${home}/search?${new URLSearchParams({ q: run })}`;
    for (const path of [listing, results]) {
      await inStore(page, path, async () => {
        await expect(page.getByRole("article")).toHaveCount(3, { timeout: 2000 });
      });
    }

    await test.step("the overlay's rows come in on the first open only", async () => {
      const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const shop = await context.newPage();
      await shop.goto(home);
      await watchMoves(shop);
      const overlay = await openOverlay(shop);
      const first = await movesOf(shop);
      expect(first).toContain("row: opacity");
      expect(first).toContain("row: translate");
      expect(first).toContain("panel: translate");

      // New rows for a text just take their place.
      await overlay.getByRole("combobox").fill(run);
      await expect(overlay.getByRole("group", { name: "القطع" }).getByRole("option")).toHaveCount(
        3,
      );
      await shop.waitForTimeout(500);
      expect(await movesOf(shop)).toEqual([]);

      await shop.keyboard.press("Escape");
      await expect(overlay).toBeHidden();
      await shop.waitForTimeout(500);
      await movesOf(shop);
      await openOverlay(shop);
      expect((await movesOf(shop)).filter((move) => move.startsWith("row"))).toEqual([]);
      await context.close();
    });

    await test.step("with reduced motion they only fade", async () => {
      const context = await browser.newContext({
        viewport: { width: 1440, height: 900 },
        reducedMotion: "reduce",
      });
      const shop = await context.newPage();
      await shop.goto(home);
      await watchMoves(shop);
      await openOverlay(shop);
      const moves = await movesOf(shop);
      expect(moves).toContain("row: opacity");
      expect(moves.filter((move) => /translate|transform|scale/.test(move))).toEqual([]);

      await shop.goto(listing);
      await watchMoves(shop);
      await shop.getByRole("button", { name: /^تصفية/ }).click();
      await expect(shop.getByRole("dialog").getByRole("slider")).toHaveCount(2);
      expect((await movesOf(shop)).filter((move) => /translate|transform/.test(move))).toEqual([]);
      await context.close();
    });

    for (const width of [390, 1440]) {
      await test.step(`nothing shifts at ${width}px`, async () => {
        const context = await browser.newContext({
          viewport: { width, height: 844 },
          locale: "ar-EG",
        });
        const shop = await context.newPage();
        await watchShifts(shop);
        // The browser does not count what moves within half a second of a press, so for a press the places
        // of the heading, the toolbar and the first card are compared too.
        const places = () =>
          shop.evaluate(() =>
            ["h1", "main [role=group]", "main ul li article"].map((part) => {
              const box = document.querySelector(part)?.getBoundingClientRect();
              return box && [Math.round(box.left), Math.round(box.top + scrollY)];
            }),
          );
        const cards = shop.getByRole("main").getByRole("article");
        for (const path of [`${results}&onSale=true`, results, `${listing}?minPrice=600`]) {
          await shop.goto(path);
          await expect(cards.first()).toBeVisible();
          await shop.evaluate(() => document.fonts.ready);
          await shop.waitForTimeout(500);
          const shifts = await shop.evaluate(() => window.shifts);
          expect(shifts, `${path}: ${JSON.stringify(shifts)}`).toEqual([]);
        }

        // A quick chip changes the results: the toolbar and the first card stay where they are.
        await shop.goto(results);
        await expect(cards).toHaveCount(3);
        await shop.waitForTimeout(500);
        const before = await places();
        await shop.getByRole("button", { name: "تخفيضات" }).click();
        await expect(cards).toHaveCount(1);
        await shop.waitForTimeout(700);
        expect(await places()).toEqual(before);
        await shop.getByRole("button", { name: "تخفيضات" }).click();
        await expect(cards).toHaveCount(3);
        await shop.waitForTimeout(700);
        expect(await places()).toEqual(before);
        const shifts = await shop.evaluate(() => window.shifts);
        expect(shifts, JSON.stringify(shifts)).toEqual([]);

        // With a slow answer, the row of chips makes and gives back its room at the press, not when the
        // results arrive.
        await shop.goto(listing);
        await expect(cards).toHaveCount(3);
        await shop.route(/_rsc=/, async (route) => {
          await new Promise((done) => setTimeout(done, 1500));
          await route.continue();
        });
        // The grid, not a card: cards are still rising into place when they first show.
        const grid = shop.getByRole("main").locator("ul:has(article)").first();
        const top = () =>
          grid.evaluate((list) => Math.round(list.getBoundingClientRect().top + scrollY));
        const without = await top();
        await shop.getByRole("button", { name: /^تصفية/ }).click();
        const drawer = shop.getByRole("dialog");
        await drawer.getByRole("slider").first().focus();
        await shop.keyboard.press("ArrowLeft");
        await drawer.getByRole("button", { name: "عرض نتيجتين" }).click();
        await expect.poll(top, { timeout: 1000 }).toBeGreaterThan(without);
        const withChip = await top();
        await expect(cards).toHaveCount(3);
        await expect(cards).toHaveCount(2);
        expect(await top()).toBe(withChip);
        await shop.getByRole("button", { name: /^إزالة/ }).click();
        await expect.poll(top, { timeout: 1000 }).toBe(without);
        await expect(cards).toHaveCount(2);
        await expect(cards).toHaveCount(3);
        expect(await top()).toBe(without);
        await context.close();
      });
    }
  } finally {
    for (const id of products)
      expect((await api(page, "DELETE", `/products/${id}`)).ok()).toBe(true);
    expect((await api(page, "DELETE", `/categories/${category}`)).ok()).toBe(true);
  }
});

test("the bag slides in, only fades on request, and shifts nothing", async ({ page, browser }) => {
  test.slow();
  await signIn(page);
  const run = Date.now().toString(36);
  const category = await makeCategory(page, "قطع لحركة الحقيبة", `Bag motion ${run}`, false);
  const products: number[] = [];
  const variants: number[] = [];
  const origin = new URL(home).origin;
  const bagIcon = (shop: Page) =>
    shop.getByRole("banner").getByRole("link", { name: /^الحقيبة [٠-٩]/ });
  /** A new guest's browser, with this many different pieces in the bag and as favourites. */
  const guest = async (count: number, options: Parameters<typeof browser.newContext>[0]) => {
    const context = await browser.newContext({ locale: "ar-EG", ...options });
    for (let i = 0; i < count; i++) {
      const added = await context.request.post(`${origin}/api/v1/cart/items`, {
        data: { variantId: variants[i], quantity: 1 },
      });
      expect(added.ok(), await added.text()).toBe(true);
      const saved = await context.request.put(`${origin}/api/v1/favorites/${products[i]}`);
      expect(saved.ok(), await saved.text()).toBe(true);
    }
    return context;
  };
  try {
    for (let i = 1; i <= 4; i++) {
      const id = await makeProduct(
        page,
        category,
        { ar: `وشاح متحرك ${run} ${i}`, en: `Moving scarf ${run} ${i}` },
        { stock: 5, picture: true, publish: true },
      );
      products.push(id);
      const [variant] = (await read<components["schemas"]["ProductView"]>(page, `/products/${id}`))
        .variants;
      if (!variant) throw new Error("The product has no variant");
      variants.push(variant.id);
    }

    for (const reducedMotion of ["no-preference", "reduce"] as const) {
      await test.step(`the drawer with ${reducedMotion}`, async () => {
        const context = await guest(1, { viewport: { width: 1440, height: 900 }, reducedMotion });
        const shop = await context.newPage();
        await shop.goto(home);
        await expect(bagIcon(shop)).toBeVisible();
        await watchMoves(shop);
        const drawer = shop.getByRole("dialog", { name: "حقيبتكِ" });
        const slides = async () => {
          await shop.waitForTimeout(400);
          const moves = await movesOf(shop);
          if (reducedMotion === "reduce") {
            expect(moves).toContain("panel: opacity");
            expect(moves.filter((move) => /translate|transform|scale/.test(move))).toEqual([]);
          } else {
            expect(moves).toContain("panel: translate");
            expect(moves).not.toContain("panel: opacity");
          }
        };
        await bagIcon(shop).click();
        await expect(drawer).toBeVisible();
        await slides();
        await expect(drawer).toHaveCSS("opacity", "1");
        // It rests against the inline end: the left in Arabic.
        expect((await drawer.boundingBox())?.x).toBe(0);
        await shop.keyboard.press("Escape");
        await expect(drawer).toBeHidden();
        await slides();
        await context.close();
      });
    }

    for (const width of [390, 1440]) {
      await test.step(`nothing shifts at ${width}px`, async () => {
        for (const count of [0, 1, 4]) {
          const context = await guest(count, { viewport: { width, height: 844 } });
          const shop = await context.newPage();
          await watchShifts(shop);
          // Slow enough for the placeholders to be drawn first.
          await shop.route(/\/api\/v1\/(cart|favorites)\?/, async (route) => {
            await new Promise((done) => setTimeout(done, 1200));
            await route.continue();
          });
          for (const path of ["cart", "favorites"]) {
            await shop.goto(`${home}/${path}`);
            await expect(
              shop
                .getByRole("main")
                .locator("ul[aria-hidden], [aria-hidden] > .border-b")
                .filter({ visible: true })
                .first(),
            ).toBeVisible();
            const loaded = shop
              .getByRole("main")
              .locator(
                count
                  ? path === "cart"
                    ? "[data-line]"
                    : "article"
                  : "[data-cart-empty], [data-favorites-empty]",
              );
            await expect(loaded).toHaveCount(count || 1);
            await shop.waitForTimeout(700);
            const shifts = await shop.evaluate(() => window.shifts);
            expect.soft(shifts, `${path} with ${count}: ${JSON.stringify(shifts)}`).toEqual([]);
          }
          await context.close();
        }

        // The browser does not count what moves within half a second of a press, so the places are compared too.
        const context = await guest(4, { viewport: { width, height: 844 } });
        const shop = await context.newPage();
        await watchShifts(shop);
        await shop.goto(`${home}/cart`);
        const lines = shop.getByRole("main").locator("[data-line]");
        await expect(lines).toHaveCount(4);
        await shop.evaluate(() => document.fonts.ready);
        await shop.waitForTimeout(500);
        const places = () =>
          shop.evaluate(
            (wide) =>
              // Under the lines on a phone, the summary has to come up with them.
              ["h1", "main [data-line]", ...(wide ? ["main .lg\\:sticky"] : [])].map((part) => {
                const box = document.querySelector(part)?.getBoundingClientRect();
                return box && [box.left, box.top + scrollY, box.width].map(Math.round);
              }),
            width >= 1024,
          );
        const before = await places();
        expect(before).not.toContain(undefined);
        await lines
          .nth(1)
          .getByRole("button", { name: /^إزالة/ })
          .click();
        await expect(lines).toHaveCount(3);
        await shop.waitForTimeout(700);
        expect(await places()).toEqual(before);
        const shifts = await shop.evaluate(() => window.shifts);
        expect(shifts, JSON.stringify(shifts)).toEqual([]);
        await context.close();
      });
    }
  } finally {
    for (const id of products)
      expect((await api(page, "DELETE", `/products/${id}`)).ok()).toBe(true);
    expect((await api(page, "DELETE", `/categories/${category}`)).ok()).toBe(true);
  }
});

/** The shop's layout also holds some that are hidden until she goes to another page. */
const placeholders = (page: Page) =>
  page.getByRole("main").locator("span[aria-hidden].bg-surface-sunken").filter({ visible: true });

/** What this page has shifted since the last time it was asked. */
async function expectNoShifts(page: Page, where: string) {
  await page.waitForTimeout(700);
  const shifts = await page.evaluate(() => window.shifts.splice(0));
  expect.soft(shifts, `${where}: ${JSON.stringify(shifts)}`).toEqual([]);
}

test("the sign-in and her account shift nothing, and only fade on request", async ({ browser }) => {
  test.slow();
  const shop = await deliverToTwo(browser);
  const origin = new URL(home).origin;
  const title = (page: Page, name: string) =>
    page.getByRole("heading", { level: 1, name, exact: true });
  /** A new customer with two addresses. */
  const customer = async (options: Parameters<typeof browser.newContext>[0]) => {
    const context = await browser.newContext({ locale: "ar-EG", baseURL: origin, ...options });
    await registerCustomer(context, newPhone(), "مريم أحمد");
    const governorates = await context.request.get("/api/v1/governorates?lang=ar");
    const [governorate] = (await governorates.json()) as { id: number }[];
    for (const label of ["المنزل", "العمل"]) {
      const saved = await context.request.post("/api/v1/me/addresses", {
        data: {
          governorateId: governorate?.id,
          city: "مدينة نصر",
          street: "شارع الطيران",
          building: "12",
          label,
        },
      });
      expect(saved.ok(), await saved.text()).toBe(true);
    }
    return context;
  };

  try {
    for (const width of [390, 1440]) {
      await test.step(`each step of the sign-in at ${width}px`, async () => {
        const context = await browser.newContext({
          locale: "ar-EG",
          viewport: { width, height: 844 },
        });
        const page = await context.newPage();
        await watchShifts(page);
        await page.goto(`${home}/login`);
        await expect(title(page, "تسجيل الدخول")).toBeFocused();
        await expectNoShifts(page, "the phone");
        expect(await movement(page)).toEqual({ moved: [], loops: [] });
        await page.getByRole("textbox", { name: "رقم الموبايل" }).fill(newPhone());
        await page.keyboard.press("Enter");
        await expect(title(page, "اكتبي رمز التحقق")).toBeFocused();
        // The steps differ in height, so each is measured from the reload that a phone does by itself.
        await page.reload();
        await expect(title(page, "اكتبي رمز التحقق")).toBeFocused();
        await expectNoShifts(page, "the code");
        await page.getByRole("textbox", { name: "رمز التحقق" }).fill(CODE);
        await expect(title(page, "أكملي بياناتكِ")).toBeFocused();
        await page.reload();
        await expect(title(page, "أكملي بياناتكِ")).toBeFocused();
        await expectNoShifts(page, "her details");
        await context.close();
      });

      await test.step(`the pages of her account at ${width}px`, async () => {
        const context = await customer({ viewport: { width, height: 844 } });
        const page = await context.newPage();
        await watchShifts(page);
        // Slow enough for the placeholders to be drawn first.
        await page.route(/\/api\/v1\/(me|favorites|governorates)\b/, async (route) => {
          await new Promise((done) => setTimeout(done, 1200));
          await route.continue();
        });
        const main = page.getByRole("main");
        for (const [path, loaded] of [
          ["account", main.getByRole("textbox", { name: "الاسم الكامل" })],
          ["account/favorites", main.locator("[data-favorites-empty]")],
          ["account/addresses", main.getByRole("heading", { name: "العمل" })],
        ] as const) {
          await page.goto(`${home}/${path}`);
          await expect(placeholders(page).first()).toBeVisible();
          await expect(loaded).toBeVisible();
          await expectNoShifts(page, path);
        }
        await page.goto(`${home}/account/orders`);
        await expect(main.getByText("لا توجد طلبات بعد")).toBeVisible();
        await expectNoShifts(page, "account/orders");
        await context.close();
      });
    }

    for (const reducedMotion of ["no-preference", "reduce"] as const) {
      await test.step(`the question before deleting an address with ${reducedMotion}`, async () => {
        const context = await customer({ viewport: { width: 390, height: 844 }, reducedMotion });
        const page = await context.newPage();
        await page.goto(`${home}/account/addresses`);
        const erase = page.getByRole("button", { name: "احذفي العمل" });
        await expect(erase).toBeVisible();
        await watchMoves(page);
        await erase.click();
        const dialog = page.getByRole("dialog", { name: "حذف العنوان" });
        await expect(dialog).toHaveCSS("opacity", "1");
        const moves = await movesOf(page);
        expect(moves).toContain("panel: opacity");
        if (reducedMotion === "reduce")
          expect(moves.filter((move) => /translate|transform|scale/.test(move))).toEqual([]);
        await dialog.getByRole("button", { name: "إلغاء" }).click();
        await expect(dialog).toBeHidden();

        // Once everything is there, nothing on these pages keeps moving.
        for (const path of ["account/addresses", "account", "account/orders"]) {
          await page.goto(`${home}/${path}`);
          await expect(page.getByRole("main").getByRole("heading", { level: 1 })).toBeVisible();
          await expect(placeholders(page)).toHaveCount(0);
          await page.waitForTimeout(700);
          expect(await movement(page), path).toEqual({ moved: [], loops: [] });
        }
        await context.close();
      });
    }
  } finally {
    await shop.restore();
  }
});

test("ordering and following the order shift nothing, and only fade on request", async ({
  browser,
}) => {
  test.slow();
  const shop = await openShop(browser, { "فستان سهرة من الساتان": 1200, "وشاح حرير": 300 });
  const bag: [Piece, number][] = [
    [shop.piece("فستان سهرة من الساتان"), 1],
    [shop.piece("وشاح حرير"), 1],
  ];
  /** A new customer who has ordered once and has a full bag again. */
  const customer = async (options: Parameters<typeof browser.newContext>[0]) => {
    const context = await browser.newContext({ locale: "ar-EG", ...options });
    await registerCustomer(context, newPhone(), "مريم أحمد");
    await saveAddress(context, "المنزل");
    await fillBag(context, bag);
    const number = await orderBag(context);
    await fillBag(context, bag);
    return { context, page: await context.newPage(), number };
  };
  /** Each page, and what is there once it has loaded. */
  const pages = (page: Page, number: string) => {
    const main = page.getByRole("main");
    return [
      ["checkout", main.getByRole("radio", { name: "المنزل" })],
      [`checkout/success/${number}`, main.getByRole("heading", { name: "شكراً لكِ، وصلنا طلبكِ" })],
      ["account/orders", main.getByText(number, { exact: true })],
      [`account/orders/${number}`, main.getByRole("heading", { name: "حالة الطلب" })],
    ] as const;
  };

  try {
    for (const width of [390, 1440])
      await test.step(`each page at ${width}px`, async () => {
        const { context, page, number } = await customer({ viewport: { width, height: 844 } });
        await watchShifts(page);
        // Slow enough for the placeholders to be drawn first.
        await page.route(/\/api\/v1\/(me|checkout|governorates)\b/, async (route) => {
          await new Promise((done) => setTimeout(done, 1200));
          await route.continue();
        });
        for (const [path, loaded] of pages(page, number)) {
          await page.goto(`${home}/${path}`);
          await expect(placeholders(page).first()).toBeVisible();
          await expect(loaded).toBeVisible();
          await expectNoShifts(page, path.replace(number, "…"));
        }
        await context.close();
      });

    for (const reducedMotion of ["no-preference", "reduce"] as const)
      await test.step(`the check mark and the question before cancelling with ${reducedMotion}`, async () => {
        const { context, page, number } = await customer({
          viewport: { width: 390, height: 844 },
          reducedMotion,
        });
        // Once everything is there, nothing on these pages keeps moving.
        for (const [path, loaded] of pages(page, number)) {
          await page.goto(`${home}/${path}`);
          await expect(loaded).toBeVisible();
          await expect(placeholders(page)).toHaveCount(0);
          await page.waitForTimeout(700);
          expect(await movement(page), path).toEqual({ moved: [], loops: [] });
        }

        await page.goto(`${home}/checkout/success/${number}`);
        const mark = page.locator("[data-drawn]");
        await expect(mark).toBeVisible();
        const drawn = await mark.evaluate((element) =>
          [element, element.parentElement].map(
            (part) => part && getComputedStyle(part).animationName,
          ),
        );
        expect(drawn).toEqual(
          reducedMotion === "reduce" ? ["none", "none"] : ["mark-draw", "mark-appear"],
        );

        await page.goto(`${home}/account/orders/${number}`);
        const cancel = page.getByRole("button", { name: "ألغي الطلب" });
        await expect(cancel).toBeVisible();
        await watchMoves(page);
        await cancel.click();
        const dialog = page.getByRole("dialog", { name: "هل تريدين إلغاء هذا الطلب؟" });
        await expect(dialog).toHaveCSS("opacity", "1");
        const moves = await movesOf(page);
        expect(moves).toContain("panel: opacity");
        if (reducedMotion === "reduce")
          expect(moves.filter((move) => /translate|transform|scale/.test(move))).toEqual([]);
        await dialog.getByRole("button", { name: "أبقي الطلب" }).click();
        await expect(dialog).toBeHidden();
        await context.close();
      });
  } finally {
    await shop.close();
  }
});

test("the discount joins the totals once, only fades on request, and shifts nothing", async ({
  browser,
}) => {
  test.slow();
  const shop = await openShop(browser, { "فستان سهرة من الساتان": 1200, "وشاح حرير": 300 });
  const code = await shop.makeCoupon();
  const bag: [Piece, number][] = [
    [shop.piece("فستان سهرة من الساتان"), 1],
    [shop.piece("وشاح حرير"), 1],
  ];
  const guest = async (options: Parameters<typeof browser.newContext>[0]) => {
    const context = await browser.newContext({ locale: "ar-EG", ...options });
    await fillBag(context, bag);
    return { context, page: await context.newPage() };
  };
  const discount = (part: Locator) => part.locator("dl > div").filter({ hasText: `(${code})` });
  const apply = async (part: Locator) => {
    await part.getByRole("button", { name: "عندكِ كود خصم؟" }).click();
    await part.getByRole("textbox", { name: "كود الخصم" }).fill(code);
    await part.getByRole("button", { name: "تطبيق" }).click();
    await expect(discount(part)).toContainText("−٣٠٠ ج.م");
  };

  try {
    for (const reducedMotion of ["no-preference", "reduce"] as const)
      await test.step(`the chip and the line with ${reducedMotion}`, async () => {
        const { context, page } = await guest({
          viewport: { width: 390, height: 844 },
          reducedMotion,
        });
        const main = page.getByRole("main");
        await page.goto(`${home}/cart`);
        await expect(main.locator("[data-line]")).toHaveCount(2);
        await watchMoves(page);
        await apply(main);
        await page.waitForTimeout(500);
        const moves = await movesOf(page);
        expect(moves).toContain("line: opacity");
        if (reducedMotion === "reduce")
          expect(moves.filter((move) => /translate|transform|scale/.test(move))).toEqual([]);
        else expect(moves).toContain("line: translate");

        // Another amount takes the place of the old one, and the line stays where it is.
        await main.getByRole("button", { name: "زيادة" }).first().click();
        await expect(discount(main)).toContainText("−٣٦٠ ج.م");
        await page.waitForTimeout(500);
        expect(await movesOf(page)).toEqual([]);
        expect(await movement(page)).toEqual({ moved: [], loops: [] });
        await context.close();
      });

    for (const width of [390, 1440])
      await test.step(`nothing shifts at ${width}px`, async () => {
        // The browser does not count what moves within half a second of a press, so the places are compared too.
        const { context, page } = await guest({ viewport: { width, height: 844 } });
        await watchShifts(page);
        const main = page.getByRole("main");
        const drawer = page.getByRole("dialog", { name: "حقيبتكِ" });
        const places = (part: Locator, selectors: string[]) =>
          part.evaluate(
            (element, inside) =>
              inside.map((selector) => {
                const box = element.querySelector(selector)?.getBoundingClientRect();
                return box && [box.left, box.top + scrollY, box.width].map(Math.round);
              }),
            selectors,
          );
        await page.goto(`${home}/cart`);
        await expect(main.locator("[data-line]")).toHaveCount(2);
        await page.evaluate(() => document.fonts.ready);
        await page.waitForTimeout(500);
        // The totals only grow downwards.
        const parts = ["h1", "[data-line]", "section:has(> dl)", "section > dl > div"];
        const before = await places(main, parts);
        expect(before).not.toContain(undefined);
        await apply(main);
        await page.waitForTimeout(700);
        expect(await places(main, parts)).toEqual(before);
        await main.getByRole("button", { name: `إزالة الكود ${code}` }).click();
        await expect(discount(main)).toHaveCount(0);

        await page.goto(home);
        await page
          .getByRole("banner")
          .getByRole("link", { name: /^الحقيبة [٠-٩]/ })
          .click();
        await expect(drawer.locator("[data-line]")).toHaveCount(2);
        await page.waitForTimeout(700);
        const inDrawer = await places(drawer, ["h2", "[data-line]"]);
        expect(inDrawer).not.toContain(undefined);
        await apply(drawer);
        await page.waitForTimeout(700);
        expect(await places(drawer, ["h2", "[data-line]"])).toEqual(inDrawer);
        await expectNoShifts(page, "applying the code");

        // Each page that loads with the discount.
        await registerCustomer(context, newPhone(), "مريم أحمد");
        await saveAddress(context, "المنزل");
        const number = await orderBag(context);
        await fillBag(context, bag);
        await putCode(context, code);
        await page.route(/\/api\/v1\/(me|cart|checkout|governorates)\b/, async (route) => {
          await new Promise((done) => setTimeout(done, 1200));
          await route.continue();
        });
        for (const path of [
          "cart",
          "checkout",
          `checkout/success/${number}`,
          `account/orders/${number}`,
        ]) {
          await page.goto(`${home}/${path}`);
          await expect(discount(main)).toHaveCount(0);
          await expect(discount(main)).toBeVisible();
          await expectNoShifts(page, path.replace(number, "…"));
        }
        await context.close();
      });
  } finally {
    await shop.close();
  }
});

/** From the first paint on: every property that something on the page animates, and "moved" for what is out of its place. */
async function watchAnimations(page: Page) {
  await page.addInitScript(() => {
    const seen = new Set<string>();
    Object.assign(window, { seen });
    const look = () => {
      for (const { effect } of document.getAnimations())
        if (effect instanceof KeyframeEffect && effect.target?.closest("main"))
          for (const frame of effect.getKeyframes())
            for (const name of Object.keys(frame))
              if (!/offset|easing|composite/i.test(name)) seen.add(name);
      for (const part of document.querySelectorAll("main [data-reveal]")) {
        const { transform, translate, scale } = getComputedStyle(part);
        if ([transform, translate, scale].some((value) => value !== "none")) seen.add("moved");
      }
      requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  });
  return () => page.evaluate(() => [...(window as unknown as { seen: Set<string> }).seen]);
}

test("the contact page and what it answers move in, and only fade on request (014)", async ({
  browser,
}) => {
  for (const reducedMotion of ["no-preference", "reduce"] as const)
    await test.step(reducedMotion, async () => {
      const context = await browser.newContext({
        viewport: { width: 390, height: 844 },
        reducedMotion,
      });
      await replaceTurnstile(context, "fails", "passes");
      const shop = await context.newPage();
      const animated = await watchAnimations(shop);
      await shop.goto(`${home}/contact`);
      await expect(shop.getByRole("heading", { level: 1 })).toBeVisible();
      expect(await scrollThrough(shop)).toEqual([]);
      await fillIn(shop, `0${newPhone()}`, "هل يتوفر الفستان بمقاس أكبر؟");
      const send = shop.getByRole("button", { name: "إرسال الرسالة" });
      await send.click();
      await expect(shop.getByRole("alert").filter({ hasText: "لم يكتمل التحقق" })).toHaveCSS(
        "opacity",
        "1",
      );
      await send.click();
      await expect(received(shop)).toBeVisible();
      await expect(shop.locator("[data-sent]")).toHaveCSS("opacity", "1");

      const seen = await animated();
      const moves = seen.filter((name) =>
        /moved|translate|transform|scale|rotate|clip|width|height|inset|margin/i.test(name),
      );
      expect(seen).toContain("opacity");
      if (reducedMotion === "reduce") expect(moves).toEqual([]);
      else expect(moves).not.toEqual([]);
      expect(await movement(shop)).toEqual({ moved: [], loops: [] });
      await context.close();
    });
});
