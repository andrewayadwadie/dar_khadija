import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";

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
    await expect(menu.getByRole("link", { name: "فساتين" })).toBeVisible();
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
        await expect(page.getByRole("dialog")).toBeVisible();
        expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
      });
    }
  }
});
