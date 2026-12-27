import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import { dashboardUrl, pretendSignedIn } from "./support/dashboard";

const storefront = "http://localhost:3000";
test.use({ baseURL: dashboardUrl });

test.beforeEach(({ context }) => pretendSignedIn(context));

const desktop = { width: 1440, height: 900 };
const mobile = { width: 390, height: 844 };

const html = (page: Page) => page.locator("html");
const topBar = (page: Page) => page.getByRole("banner");
const sidebar = (page: Page) => page.getByRole("navigation", { name: /^(لوحة التحكم|Dashboard)$/ });
const menuButton = (page: Page) => page.getByRole("button", { name: /^(القائمة|Menu)$/ });

test.describe("sidebar", () => {
  test("shows the brand and the sections on a wide screen", async ({ page }) => {
    await page.setViewportSize(desktop);
    await page.goto("/ar");

    await expect(page).toHaveTitle(/لوحة تحكم دار خديجة/);
    await expect(
      page.getByRole("heading", { level: 1, name: /^(صباح|مساء) الخير، ندى$/ }),
    ).toBeVisible();
    await expect(menuButton(page)).toBeHidden();
    await expect(page.getByText("البريد الإلكتروني للبراند غير مضبوط")).toBeVisible();
    const logo = page.getByRole("complementary").locator("img");
    await expect
      .poll(() => logo.evaluate((img: HTMLImageElement) => img.naturalWidth))
      .toBeGreaterThan(0);
    await expect(sidebar(page).getByRole("link", { name: "نظرة عامة" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    await expect(sidebar(page).getByRole("link", { name: "الطلبات" })).toHaveAttribute(
      "href",
      "/ar/orders",
    );
    // On the inline-start side: the right, in Arabic.
    const box = await sidebar(page).boundingBox();
    expect(box?.x).toBeGreaterThan(desktop.width / 2);
    // Where she is signed in, and as whom.
    await expect(page.getByRole("complementary").getByText("ندى سامي")).toBeVisible();
    await expect(page.getByRole("complementary").getByText("المالك")).toBeVisible();
  });

  test("its last link can be reached on a short screen", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 500 });
    await page.goto("/ar");
    const last = sidebar(page).getByRole("link", { name: "سجل التغييرات" });
    await last.scrollIntoViewIfNeeded();
    await expect(last).toBeInViewport();
  });
});

test.describe("mobile drawer", () => {
  for (const [locale, name] of [
    ["ar", "القائمة"],
    ["en", "Menu"],
  ] as const) {
    test(`/${locale} opens it from the inline-start side and Escape closes it`, async ({
      page,
    }) => {
      await page.setViewportSize(mobile);
      await page.goto(`/${locale}`);
      await expect(sidebar(page)).toBeHidden();
      await menuButton(page).click();

      const drawer = page.getByRole("dialog", { name });
      await expect(sidebar(page)).toBeVisible();
      await expect
        .poll(async () => {
          const box = await drawer.boundingBox();
          return Math.round(locale === "ar" ? (box?.x ?? 0) + (box?.width ?? 0) : (box?.x ?? -1));
        })
        .toBe(locale === "ar" ? mobile.width : 0);

      await page.keyboard.press("Escape");
      await expect(drawer).toBeHidden();
      await expect(menuButton(page)).toBeFocused();
    });
  }

  test("keeps the focus inside", async ({ page }) => {
    await page.setViewportSize(mobile);
    await page.goto("/ar");
    await menuButton(page).click();
    const drawer = page.getByRole("dialog");
    await expect(drawer).toBeVisible();

    const stops = await drawer.locator("a, button").count();
    for (let press = 0; press < stops + 3; press++) {
      await page.keyboard.press("Tab");
      // The browser's own toolbar is one of the stops; the page then has no focused element.
      const outside = await page.evaluate(() => {
        const focused = document.activeElement;
        return focused !== document.body && !focused?.closest("dialog");
      });
      expect(outside, `after ${press + 1} presses`).toBe(false);
    }
  });

  test("keeps its controls in view on a short phone", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await page.goto("/ar");
    await menuButton(page).click();
    const drawer = page.getByRole("dialog");
    const controls = [
      drawer.getByRole("button", { name: "إغلاق" }),
      drawer.getByRole("link", { name: /English/ }),
      drawer.getByRole("button", { name: /الوضع/ }),
    ];

    for (const control of controls) await expect(control).toBeInViewport({ ratio: 1 });
    await sidebar(page).getByRole("link", { name: "سجل التغييرات" }).scrollIntoViewIfNeeded();
    for (const control of controls) await expect(control).toBeInViewport({ ratio: 1 });
  });

  test("closes when a link is chosen", async ({ page }) => {
    await page.setViewportSize(mobile);
    await page.goto("/ar");
    await menuButton(page).click();
    await sidebar(page).getByRole("link", { name: "نظرة عامة" }).click();
    await expect(page.getByRole("dialog")).toBeHidden();
  });
});

test.describe("language", () => {
  test("its choice is separate from the storefront's", async ({ page }) => {
    await page.goto("/ar");
    await topBar(page)
      .getByRole("link", { name: /English/ })
      .click();
    await expect(page).toHaveURL("/en");
    await expect(html(page)).toHaveAttribute("dir", "ltr");
    await expect(
      page.getByRole("heading", { level: 1, name: /^(Good morning|Hello), ندى$/ }),
    ).toBeVisible();

    await page.goto("/");
    await expect(page).toHaveURL("/en");
    await page.goto(storefront);
    await expect(page).toHaveURL(`${storefront}/ar`);
  });

  test("the store link opens the storefront in the same language", async ({ page }) => {
    await page.setViewportSize(desktop);
    await page.goto("/en");
    await topBar(page)
      .getByRole("button", { name: /ندى سامي/ })
      .click();
    await expect(topBar(page).getByRole("link", { name: "View store" })).toHaveAttribute(
      "href",
      `${storefront}/en`,
    );
  });
});

test("the theme follows the device, and a choice lasts", async ({ page }) => {
  await page.setViewportSize(desktop);
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/ar");
  await expect(html(page)).toHaveAttribute("data-theme", "dark");
  await topBar(page).getByRole("button", { name: /الوضع/ }).click();
  await expect(html(page)).toHaveAttribute("data-theme", "light");
  await page.reload();
  await expect(html(page)).toHaveAttribute("data-theme", "light");
});

test("search engines are told to stay out", async ({ page }) => {
  for (const path of ["/ar", "/en", "/ar/orders"]) {
    await page.goto(path);
    await expect(page.locator('meta[name="robots"]').first()).toHaveAttribute("content", /noindex/);
  }
});

test.describe("not found", () => {
  for (const javaScriptEnabled of [true, false]) {
    test.describe(javaScriptEnabled ? "with JavaScript" : "without JavaScript", () => {
      test.use({ javaScriptEnabled });

      for (const [path, locale, home] of [
        ["/fr/orders", "ar", "الرجوع للوحة التحكم"],
        ["/en/nothing-here", "en", "Back to the dashboard"],
      ] as const) {
        test(`${path} answers 404 with a link home`, async ({ page }) => {
          const response = await page.goto(path);

          expect(response?.status()).toBe(404);
          await expect(html(page)).toHaveAttribute("lang", locale);
          await expect(page.getByRole("main").getByRole("link", { name: home })).toHaveAttribute(
            "href",
            `/${locale}`,
          );
        });
      }
    });
  }
});

for (const locale of ["ar", "en"]) {
  test(`/${locale} has the landmarks, no errors and no sideways scroll`, async ({ page }) => {
    const problems: string[] = [];
    page.on("pageerror", (error) => problems.push(error.message));
    page.on("console", (message) => {
      if (message.type() === "error") problems.push(message.text());
    });
    await page.goto(`/${locale}`);
    await expect(topBar(page)).toBeVisible();
    await expect(page.getByRole("main")).toBeVisible();

    for (const width of [320, 390, 768, 1024, 1280, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      const extra = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(extra, `at ${width}px`).toBe(0);
      for (const control of await topBar(page).locator("a:visible, button:visible").all()) {
        const box = await control.boundingBox();
        expect(box?.x, `control at ${width}px`).toBeGreaterThanOrEqual(0);
        expect((box?.x ?? 0) + (box?.width ?? 0), `control at ${width}px`).toBeLessThanOrEqual(
          width,
        );
      }
    }
    expect(problems).toEqual([]);
  });
}

test.describe("accessibility", () => {
  for (const colorScheme of ["light", "dark"] as const) {
    for (const path of ["/ar", "/en", "/ar/orders"]) {
      test(`${path} has no problems in ${colorScheme}`, async ({ page }) => {
        await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
        await page.setViewportSize(desktop);
        await page.goto(path);
        // The overview's title waits for her name. Words that are still fading in have too little contrast.
        await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
        for (const word of await page.locator("h1 [data-reveal]").all()) {
          await expect(word).toHaveCSS("opacity", "1");
        }
        expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

        await page.setViewportSize(mobile);
        await menuButton(page).click();
        // The menu fades in; until then its words have too little contrast.
        await expect(page.getByRole("dialog")).toHaveCSS("opacity", "1");
        expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
      });
    }
  }
});
