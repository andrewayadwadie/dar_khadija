import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import type { components } from "../packages/api-client/src/schema";
import { api, makeCategory, read } from "./support/catalog";
import { dashboardUrl, signIn } from "./support/dashboard";
import { inStore } from "./support/storefront";

const html = (page: Page) => page.locator("html");
const themeButton = (page: Page) =>
  page.getByRole("contentinfo").getByRole("button", { name: /الوضع|mode/ });

/** Shows the footer. It fades in when a fifth of it is in view, and until then its words have too little contrast. */
async function showFooter(page: Page) {
  const footer = page.getByRole("contentinfo");
  await footer.scrollIntoViewIfNeeded();
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await expect(page.locator("[data-reveal]").filter({ has: footer })).toHaveCSS("opacity", "1");
}

test.describe("language", () => {
  test.use({ locale: "en-US" });

  test("/ opens Arabic, even in an English browser", async ({ page }) => {
    await page.goto("/");

    await expect(page).toHaveURL("/ar");
    await expect(html(page)).toHaveAttribute("lang", "ar");
    await expect(html(page)).toHaveAttribute("dir", "rtl");
    await expect(page.getByRole("contentinfo")).toContainText("٢٠");
  });

  test("the switch keeps the path and query, and / remembers it", async ({ page }) => {
    await page.goto("/ar?sort=new");
    await page
      .getByRole("banner")
      .getByRole("link", { name: /English/ })
      .click();

    await expect(page).toHaveURL("/en?sort=new");
    await expect(html(page)).toHaveAttribute("lang", "en");
    await expect(html(page)).toHaveAttribute("dir", "ltr");
    await expect(page.getByRole("contentinfo")).toContainText("20");

    await page.goto("/");
    await expect(page).toHaveURL("/en");
  });
});

test.describe("theme", () => {
  /** Records every theme the page has had, starting before it is painted. */
  async function recordThemes(page: Page) {
    await page.addInitScript(() => {
      const seen: (string | null)[] = [];
      Object.assign(window, { seenThemes: seen });
      const record = () => {
        if (document.body) seen.push(document.documentElement.getAttribute("data-theme"));
      };
      new MutationObserver(record).observe(document, {
        attributes: true,
        childList: true,
        subtree: true,
      });
    });
  }
  const seenThemes = (page: Page) =>
    page.evaluate(() => [...new Set((window as unknown as { seenThemes: string[] }).seenThemes)]);

  test("follows a dark device with no light flash", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    await recordThemes(page);
    await page.goto("/ar");
    await page.waitForLoadState("networkidle");

    expect(await seenThemes(page)).toEqual(["dark"]);
  });

  test("a choice wins over the device and lasts", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    await page.goto("/ar");
    await themeButton(page).click();
    await expect(html(page)).toHaveAttribute("data-theme", "light");

    await recordThemes(page);
    await page.reload();
    // Not "networkidle": Chrome refreshes its copy of the home page by itself, and Playwright never hears
    // that this has finished. The button is named after the theme once the page is running.
    await expect(themeButton(page)).toHaveAccessibleName("التبديل إلى الوضع الداكن");
    expect(await seenThemes(page)).toEqual(["light"]);
  });

  test("follows the device when it changes, until a choice is made", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "light" });
    await page.goto("/ar");
    await expect(html(page)).toHaveAttribute("data-theme", "light");
    await page.emulateMedia({ colorScheme: "dark" });
    await expect(html(page)).toHaveAttribute("data-theme", "dark");
  });
});

test.describe("not found", () => {
  test("an unsupported language answers 404 in Arabic with a link home", async ({ page }) => {
    const response = await page.goto("/fr/dresses");

    expect(response?.status()).toBe(404);
    await expect(html(page)).toHaveAttribute("lang", "ar");
    await expect(html(page)).toHaveAttribute("dir", "rtl");
    await expect(page).toHaveTitle(/الصفحة دي مش موجودة/);
    const outline = page.getByRole("main").getByRole("link", { name: "تسوّقي الجديد" });
    await expect(outline).not.toHaveCSS("border-top-color", "rgba(0, 0, 0, 0)");
    await page.getByRole("main").getByRole("link", { name: "الرجوع للرئيسية" }).click();
    await expect(page).toHaveURL("/ar");
  });

  test("a missing English page answers 404 in English", async ({ page }) => {
    const response = await page.goto("/en/nothing-here");

    expect(response?.status()).toBe(404);
    await expect(html(page)).toHaveAttribute("lang", "en");
    await expect(page).toHaveTitle("This page does not exist | Dar Khadija");
    await expect(
      page.getByRole("main").getByRole("link", { name: "Back to home" }),
    ).toHaveAttribute("href", "/en");
  });
});

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false, colorScheme: "dark" });

  test("the page is readable, light, and can change language", async ({ page }) => {
    await page.goto("/ar");

    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    const background = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    expect(background).toBe("rgb(246, 250, 247)");

    await page
      .getByRole("banner")
      .getByRole("link", { name: /English/ })
      .click();
    await expect(page).toHaveURL("/en");
  });

  for (const [path, locale, home] of [
    ["/fr", "ar", "الرجوع للرئيسية"],
    ["/fr/dresses", "ar", "الرجوع للرئيسية"],
    ["/en/nothing-here", "en", "Back to home"],
  ] as const) {
    test(`${path} still shows the 404 page`, async ({ page }) => {
      const response = await page.goto(path);

      expect(response?.status()).toBe(404);
      await expect(html(page)).toHaveAttribute("lang", locale);
      await expect(page.getByRole("main").getByRole("link", { name: home })).toBeVisible();
    });
  }
});

test("the home page is prebuilt, so it can be cached", async ({ request }) => {
  const response = await request.get("/ar");
  expect(response.headers()["x-nextjs-cache"]).toBe("HIT");
});

test.describe("shell", () => {
  for (const locale of ["ar", "en"]) {
    test(`/${locale} has the landmarks, the logo and no sideways scroll`, async ({ page }) => {
      const problems: string[] = [];
      page.on("pageerror", (error) => problems.push(error.message));
      page.on("console", (message) => {
        if (message.type() === "error") problems.push(message.text());
      });
      await page.goto(`/${locale}`);

      for (const role of ["banner", "main", "contentinfo"] as const) {
        await expect(page.getByRole(role)).toBeVisible();
      }
      const logo = page.getByRole("banner").locator("img").first();
      await expect(logo).toBeVisible();
      expect(await logo.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);

      for (const width of [320, 390, 768, 1024, 1280, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        const extra = await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        );
        expect(extra, `at ${width}px`).toBe(0);
        const bag = await page
          .getByRole("banner")
          .getByRole("link", { name: /^(الحقيبة|Bag)$/ })
          .boundingBox();
        expect(bag?.x, `bag at ${width}px`).toBeGreaterThanOrEqual(0);
        expect((bag?.x ?? 0) + (bag?.width ?? 0), `bag at ${width}px`).toBeLessThanOrEqual(width);
      }
      expect(problems).toEqual([]);
    });
  }

  test("the mobile menu opens, closes with Escape and returns the focus", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/ar");
    const open = page.getByRole("button", { name: "القائمة" });
    await open.click();

    const menu = page.getByRole("dialog", { name: "القائمة" });
    await expect(menu.getByRole("link", { name: "وصل حديثاً" })).toBeVisible();
    // Opens from the inline-start side: the right, in Arabic.
    await expect
      .poll(async () => {
        const box = await menu.boundingBox();
        return Math.round((box?.x ?? 0) + (box?.width ?? 0));
      })
      .toBe(390);
    expect((await menu.boundingBox())?.width).toBeCloseTo(320);

    await page.keyboard.press("Escape");
    await expect(menu).toBeHidden();
    await expect(open).toBeFocused();
  });

  test("loads both brand fonts", async ({ page }) => {
    await page.goto("/ar");
    await page.evaluate(() => document.fonts.ready);
    const loaded = await page.evaluate(() =>
      [...document.fonts].filter((font) => font.status === "loaded").map((font) => font.family),
    );
    expect(loaded.join()).toMatch(/lemonada/i);
    expect(loaded.join()).toMatch(/rubik/i);
  });
});

test.describe("accessibility", () => {
  for (const colorScheme of ["light", "dark"] as const) {
    for (const path of ["/ar", "/en", "/fr/dresses", "/en/nothing-here"]) {
      test(`${path} has no problems in ${colorScheme}`, async ({ page }) => {
        await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
        await page.goto(path);
        await showFooter(page);
        expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

        await page.setViewportSize({ width: 390, height: 844 });
        await page.getByRole("button", { name: /^(القائمة|Menu)$/ }).click();
        // The menu fades in; until then its words have too little contrast.
        await expect(page.getByRole("dialog")).toHaveCSS("opacity", "1");
        expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
      });
    }
  }
});

const storefront = process.env.SHELL_STOREFRONT_URL ?? "http://localhost:3000";

test.describe("live storefront navigation", { tag: "@api" }, () => {
  test.use({ baseURL: dashboardUrl });

  test.beforeEach(async ({ page }) => {
    test.slow();
    await signIn(page);
  });

  test("opens categories by pointer and keyboard, and keeps the header visible while a menu is open", async ({
    page,
  }) => {
    const run = Date.now().toString(36);
    const ids: number[] = [];
    const parent = { ar: "فساتين السهرة", en: `Evening dresses ${run}` };
    const child = { ar: "فساتين الساتان للمناسبات", en: `Satin occasion dresses ${run}` };
    try {
      const parentId = await makeCategory(page, parent.ar, parent.en, false);
      ids.push(parentId);
      ids.push(await makeCategory(page, child.ar, child.en, false, parentId));
      for (const [ar, en] of [
        ["عبايات للمناسبات الخاصة", "Abayas for special occasions"],
        ["شنط للسهرات والخروجات", "Bags for evenings and outings"],
        ["أحذية للمناسبات وحفلات الزفاف", "Shoes for occasions and weddings"],
        ["إكسسوارات للشغل والمناسبات", "Accessories for work and occasions"],
        ["تشكيلة ملابس يومية أنيقة", "Elegant everyday collection"],
        ["مجموعات مختارة للهدايا", "Gift collections"],
      ] as const) {
        ids.push(await makeCategory(page, ar, `${en} ${run}`, false));
      }

      const header = page.getByRole("banner");
      const desktopNav = header.getByRole("navigation");
      const more = desktopNav.getByRole("button", { name: "المزيد" });
      const trigger = desktopNav.getByRole("button", { name: `أقسام ${parent.ar}` });
      await page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" });
      await page.setViewportSize({ width: 1440, height: 800 });
      await inStore(page, `${storefront}/ar/best-sellers`, async () => {
        await expect(trigger).toBeVisible({ timeout: 2000 });
      });
      await expect(desktopNav.getByRole("link", { name: "وصل حديثاً" })).toHaveAttribute(
        "href",
        "/ar/new",
      );
      await expect(desktopNav.getByRole("link", { name: "تخفيضات" })).toHaveAttribute(
        "href",
        "/ar/search?onSale=true",
      );
      await desktopNav.getByRole("link", { name: parent.ar, exact: true }).hover();
      const subcategory = desktopNav.getByRole("link", { name: child.ar });
      await expect(subcategory).toBeVisible();
      await expect(more).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(trigger).toBeFocused();
      await page.keyboard.press("Enter");
      await expect(trigger).toHaveAttribute("aria-expanded", "true");
      await page.keyboard.press("Tab");
      await expect(desktopNav.getByRole("link", { name: `تسوّقي كل ${parent.ar}` })).toBeFocused();
      await page.keyboard.press("Escape");
      await expect(trigger).toBeFocused();
      await more.click();
      await expect(desktopNav.getByRole("link", { name: "مجموعات مختارة للهدايا" })).toBeVisible();

      // Give the empty listing enough space to test the header's behavior on every viewport.
      await page.getByRole("main").evaluate((el) => {
        el.style.minHeight = "1600px";
      });
      const top = () =>
        page.getByRole("main").evaluate((el) => el.getBoundingClientRect().top + scrollY);
      const originalTop = await top();
      await page.evaluate(() => window.scrollTo(0, 360));
      await expect(header).toHaveAttribute("data-scroll", "compact");
      await expect(more).toHaveAttribute("aria-expanded", "true");
      await page.keyboard.press("Escape");
      await page.getByRole("main").focus();
      await page.evaluate(() => window.scrollTo(0, 460));
      await expect(header).toHaveAttribute("data-scroll", "hidden");
      await expect
        .poll(() =>
          header
            .locator(":scope > div")
            .first()
            .evaluate((el) => el.getBoundingClientRect().bottom),
        )
        .toBeLessThanOrEqual(1);
      // Keyboard focus makes the hidden header reachable without moving the page.
      await header.getByRole("link", { name: "دار خديجة", exact: true }).evaluate((link) => {
        if (link instanceof HTMLElement) link.focus({ preventScroll: true });
      });
      await expect
        .poll(() =>
          header
            .locator(":scope > div")
            .first()
            .evaluate((el) => el.getBoundingClientRect().bottom),
        )
        .toBeGreaterThan(0);
      await page.getByRole("main").focus();
      await page.evaluate(() => window.scrollTo(0, 400));
      await expect(header).toHaveAttribute("data-scroll", "compact");
      await expect
        .poll(() =>
          header
            .locator(":scope > div")
            .first()
            .evaluate((el) => el.getBoundingClientRect().bottom),
        )
        .toBeGreaterThan(0);
      expect(await top()).toBe(originalTop);

      await page.setViewportSize({ width: 390, height: 844 });
      for (const [lang, menuName, expandName, subcategoryName, favourites] of [
        ["ar", "القائمة", `أقسام ${parent.ar}`, child.ar, "المفضلة"],
        ["en", "Menu", `Subcategories of ${parent.en}`, child.en, "Wishlist"],
      ] as const) {
        await page.goto(`${storefront}/${lang}/best-sellers`);
        const open = header.getByRole("button", { name: menuName, exact: true });
        await open.click();
        const drawer = page.getByRole("dialog", { name: menuName });
        const expand = drawer.getByRole("button", { name: expandName });
        await expand.click();
        await expect(expand).toHaveAttribute("aria-expanded", "true");
        await expect(drawer.getByRole("link", { name: subcategoryName })).toBeVisible();
        await expect(drawer.getByRole("link", { name: favourites })).toHaveAttribute(
          "href",
          `/${lang}/favorites`,
        );
        const box = await drawer.boundingBox();
        if (!box) throw new Error("Drawer has no bounding box");
        expect(lang === "ar" ? box.x + box.width : box.x).toBeCloseTo(lang === "ar" ? 390 : 0);
        await page.keyboard.press("Escape");
        await expect(open).toBeFocused();
      }
    } finally {
      for (const id of ids.reverse())
        expect((await api(page, "DELETE", `/categories/${id}`)).ok()).toBe(true);
    }
  });

  test("a dashboard announcement appears with its link and disappears when switched off", async ({
    page,
  }) => {
    type Settings = components["schemas"]["AdminSettings"];
    const { announcement: previous } = await read<Settings>(page, "/settings");
    const shopper = await page.context().newPage();
    const notice = shopper.getByRole("region", { name: "إعلان" });
    const text = `شحن مجاني ${Date.now() % 100_000}`;
    const save = async () => {
      await page.getByRole("button", { name: "حفظ التغييرات" }).click();
      await expect(page.getByText("كل التغييرات محفوظة", { exact: true })).toBeVisible();
    };
    try {
      await page.goto("/ar/settings/store/announcement");
      const enabled = page.getByRole("switch", { name: "مفعّل" });
      await page.getByLabel("النص بالعربي").fill(text);
      await page.getByLabel("النص بالإنجليزي").fill("Free shipping this week");
      await page.getByLabel("الرابط", { exact: true }).fill("/new");
      await page.getByLabel("يبدأ في (اختياري)").fill("");
      await page.getByLabel("ينتهي في (اختياري)").fill("");
      await enabled.check();
      await save();

      await inStore(shopper, `${storefront}/ar`, async () => {
        await expect(notice.getByRole("link", { name: text })).toHaveAttribute("href", "/ar/new", {
          timeout: 1500,
        });
      });
      await enabled.uncheck();
      await save();
      await inStore(shopper, `${storefront}/ar`, async () => {
        await expect(notice).toHaveCount(0, { timeout: 1500 });
      });
    } finally {
      await shopper.close();
      const { announcement } = await read<Settings>(page, "/settings");
      expect(
        (
          await api(page, "PUT", "/settings/announcement", {
            ...previous,
            version: announcement.version,
          })
        ).ok(),
      ).toBe(true);
    }
  });
});
