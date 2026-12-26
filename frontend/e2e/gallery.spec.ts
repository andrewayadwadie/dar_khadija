import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import { dashboardUrl, pretendSignedIn } from "./support/dashboard";

const apps = [
  { name: "storefront", url: "http://localhost:3000" },
  { name: "dashboard", url: dashboardUrl },
];
/** The gallery is in the build only when it was made with ENABLE_GALLERY=true ("pnpm e2e:gallery"). */
const enabled = process.env.ENABLE_GALLERY === "true";

const components = [
  "AnnouncementBar",
  "Header",
  "Footer",
  "SocialLinks",
  "Button",
  "IconButton",
  "Icon",
  "LanguageSwitch",
  "ThemeToggle",
  "Badge",
  "Avatar",
  "Price",
  "Rating",
  "RatingBars",
  "TextField",
  "StarInput",
  "Select",
  "SearchPicker",
  "Checkbox",
  "Switch",
  "CodeInput",
  "QuantityStepper",
  "SizePicker",
  "ColorSwatches",
  "Chip",
  "Tabs",
  "Menu",
  "Breadcrumbs",
  "Alert",
  "Toast",
  "Modal",
  "Drawer",
  "Skeleton",
  "Timeline",
  "ProductCard",
  "ProductGallery",
  "ProductLightbox",
  "SuggestionsList",
  "PriceRange",
  "CartItem",
  "OrderSummary",
  "DataTable",
  "StatTile",
  "BarChart",
  "Reveal",
  "RevealWords",
  "RevealLines",
  "Stagger",
  "SectionTransition",
  "ParallaxPattern",
  "FlutterLogo",
  "HoverTitle",
  "MagneticButton",
  "PressableButton",
  "Shimmer",
];

const example = (page: Page, name: string) => page.getByRole("region", { name, exact: true });

/** The tests check the pages, not the API, so the answer comes from here. */
async function mockPing(page: Page) {
  await page.route("**/api/v1/ping", (route) =>
    route.fulfill({
      json: { version: "9.8.7", time: "2026-12-15T10:00:00Z" },
      headers: {
        "access-control-allow-origin": new URL(page.url()).origin,
        "access-control-allow-credentials": "true",
      },
    }),
  );
}

for (const app of apps) {
  test.describe(app.name, () => {
    test.use({ baseURL: app.url });

    test.describe("a normal production build", () => {
      test.skip(enabled, "This build has the gallery.");
      // Without a session the dashboard soon leaves its 404 page for the sign-in page.
      test.beforeEach(({ context }) =>
        app.name === "dashboard" ? pretendSignedIn(context) : undefined,
      );

      for (const locale of ["ar", "en"]) {
        test(`/${locale}/gallery is the normal 404 page`, async ({ page }) => {
          const response = await page.goto(`/${locale}/gallery`);
          expect(response?.status()).toBe(404);
          await expect(
            page.getByRole("heading", {
              level: 1,
              name: locale === "ar" ? "الصفحة دي مش موجودة" : "This page does not exist",
            }),
          ).toBeVisible();
        });
      }
    });

    test.describe("a gallery build", () => {
      test.skip(!enabled, "Run it with: pnpm e2e:gallery");
      test.beforeEach(({ page }) => mockPing(page));

      for (const locale of ["ar", "en"]) {
        for (const theme of ["light", "dark"] as const) {
          test(`/${locale} ${theme}: shows every component, accessible and inside the page`, async ({
            page,
          }) => {
            const errors: string[] = [];
            page.on("pageerror", (error) => errors.push(error.message));
            page.on("console", (message) => {
              if (message.type() === "error") errors.push(message.text());
            });
            await page.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" });
            await page.goto(`/${locale}/gallery`);

            await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
            await expect(page.locator("html")).toHaveAttribute(
              "dir",
              locale === "ar" ? "rtl" : "ltr",
            );
            for (const name of components) {
              await example(page, name).scrollIntoViewIfNeeded();
              await expect(example(page, name), name).toBeVisible();
            }
            await expect
              .poll(() =>
                page.evaluate(
                  () =>
                    [...document.querySelectorAll("[data-reveal]")].filter(
                      (element) => getComputedStyle(element).opacity !== "1",
                    ).length,
                ),
              )
              .toBe(0);
            expect(
              await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
            ).toBeLessThanOrEqual(0);

            const { violations } = await new AxeBuilder({ page })
              .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
              .analyze();
            expect(violations.map(({ id, nodes }) => [id, nodes.map((node) => node.html)])).toEqual(
              [],
            );
            expect(errors).toEqual([]);
          });
        }
      }

      test("shows the API version, read through the generated client", async ({ page }) => {
        const request = page.waitForRequest("**/api/v1/ping");
        await page.goto("/ar/gallery");
        await request;
        await expect(page.getByTestId("api-version")).toHaveText("9.8.7");
      });

      test("no component moves the page by itself", async ({ page }) => {
        await page.goto("/ar/gallery");
        // The answer is on the page only after the components have started.
        await expect(page.getByTestId("api-version")).toHaveText("9.8.7");
        expect(await page.evaluate(() => window.scrollY)).toBe(0);
      });

      for (const locale of ["ar", "en"]) {
        test(`/${locale}: the row of her account shows the whole link that Tab reaches`, async ({
          page,
        }) => {
          await page.setViewportSize({ width: 320, height: 700 });
          await page.goto(`/${locale}/gallery`);
          await expect(page.getByTestId("api-version")).toHaveText("9.8.7");
          const row = example(page, "AccountNav").getByRole("list");
          const links = row.getByRole("link");
          await links.first().focus();
          for (let index = 0; index < (await links.count()); index++) {
            if (index) await page.keyboard.press("Tab");
            await expect(links.nth(index)).toBeFocused();
            await expect(links.nth(index)).toBeInViewport({ ratio: 1 });
          }
        });
      }

      test("a section moves in when she reaches it", async ({ page }) => {
        const state = () =>
          example(page, "Reveal")
            .locator("[data-reveal]")
            .first()
            .evaluate((element) => {
              const { opacity, transform } = getComputedStyle(element);
              // Motion writes 0.001 for an opacity of 0.
              return { shown: Number(opacity) > 0.01, moves: transform !== "none" };
            });

        await page.goto("/ar/gallery");
        expect(await state()).toEqual({ shown: false, moves: true });
        await example(page, "Reveal").scrollIntoViewIfNeeded();
        await expect.poll(state).toEqual({ shown: true, moves: false });
      });

      test("with reduced motion a section only fades", async ({ page }) => {
        await page.emulateMedia({ reducedMotion: "reduce" });
        await page.goto("/ar/gallery");
        const section = example(page, "Reveal").locator("[data-reveal]").first();
        await section.evaluate((element) => {
          const seen = new Set<string>();
          Object.assign(window, { seen });
          const look = () => {
            const { opacity, transform } = getComputedStyle(element);
            if (Number(opacity) > 0.01) seen.add(transform);
            requestAnimationFrame(look);
          };
          look();
        });
        await section.scrollIntoViewIfNeeded();
        await expect(section).toHaveCSS("opacity", "1");
        expect(
          await page.evaluate(() => [...(window as unknown as { seen: Set<string> }).seen]),
        ).toEqual(["none"]);
      });

      test("with reduced motion nothing turns or moves by itself", async ({ page }) => {
        await page.emulateMedia({ reducedMotion: "reduce" });
        await page.goto("/ar/gallery");
        const running = await page.evaluate(() =>
          document
            .getAnimations()
            .flatMap((animation) => (animation.effect as KeyframeEffect).getKeyframes())
            .flatMap(Object.keys),
        );
        // The button that is loading still shows that it is busy.
        expect(running).toContain("opacity");
        for (const movement of ["transform", "translate", "rotate", "scale"]) {
          expect(running).not.toContain(movement);
        }
      });

      test("fields in a row stay level, also when one has an error", async ({ page }) => {
        await page.setViewportSize({ width: 1280, height: 900 });
        await page.goto("/ar/gallery");
        const [first, second] = await example(page, "Select").getByRole("combobox").all();
        expect((await first?.boundingBox())?.y).toBe((await second?.boundingBox())?.y);
      });

      test("the order summary keeps its padding on a phone", async ({ page }) => {
        await page.setViewportSize({ width: 360, height: 800 });
        await page.goto("/ar/gallery");
        const button = example(page, "OrderSummary").getByRole("button", { name: "إتمام الشراء" });
        const gaps = await button.evaluate((element) => {
          const inner = element.getBoundingClientRect();
          const outer = element.closest("section")?.getBoundingClientRect() ?? inner;
          return [inner.left - outer.left, outer.right - inner.right].map(Math.round);
        });
        expect(gaps).toEqual([24, 24]);
      });

      for (const name of ["Modal", "Drawer"]) {
        test(`${name}: keeps the keyboard inside, closes with Escape and gives focus back`, async ({
          page,
        }) => {
          await page.goto("/ar/gallery");
          const opener = example(page, name).getByRole("button").first();
          await opener.click();
          const dialog = page.getByRole("dialog");
          await expect(dialog).toBeVisible();
          await expect(dialog).toHaveCSS("opacity", "1");
          const { violations } = await new AxeBuilder({ page }).include("dialog[open]").analyze();
          expect(violations.map(({ id }) => id)).toEqual([]);
          for (let press = 0; press < 5; press++) {
            await page.keyboard.press("Tab");
            // The browser's own bar is also a stop: then the page has no focused element.
            expect(
              await page.evaluate(
                () =>
                  document.activeElement === document.body ||
                  document.activeElement?.closest("dialog") !== null,
              ),
            ).toBe(true);
          }
          await page.keyboard.press("Escape");
          await expect(dialog).toBeHidden();
          await expect(opener).toBeFocused();
        });
      }

      test("can be read without JavaScript", async ({ browser }) => {
        const context = await browser.newContext({ javaScriptEnabled: false });
        const page = await context.newPage();
        await page.goto(`${app.url}/ar/gallery`);
        for (const name of ["Reveal", "RevealWords", "RevealLines", "SectionTransition"]) {
          const part = example(page, name).locator("[data-reveal]").first();
          await expect(part, name).toHaveCSS("opacity", "1");
          await expect(part, name).toHaveCSS("clip-path", "none");
        }
        await context.close();
      });

      test("mirrors what is on the side", async ({ page }) => {
        const badgeSide = async () => {
          const card = example(page, "ProductCard").getByRole("article").first();
          const badge = await card.getByText(/^(جديد|New)$/).boundingBox();
          const box = await card.boundingBox();
          return (badge?.x ?? 0) - (box?.x ?? 0) < (box?.width ?? 0) / 2 ? "left" : "right";
        };
        await page.goto("/ar/gallery");
        expect(await badgeSide()).toBe("right");
        await page.goto("/en/gallery");
        expect(await badgeSide()).toBe("left");
      });

      test("product gallery: thumbnails at the inline start, a viewer in the page's direction", async ({
        page,
      }) => {
        await page.setViewportSize({ width: 1280, height: 900 });
        for (const [locale, side] of [
          ["ar", "right"],
          ["en", "left"],
        ] as const) {
          await page.goto(`/${locale}/gallery`);
          const gallery = example(page, "ProductGallery");
          await gallery.scrollIntoViewIfNeeded();
          const thumbs = await gallery.locator("[data-gallery-thumbs]").boundingBox();
          const stage = await gallery.locator("[data-gallery-viewport]").boundingBox();
          expect((thumbs?.x ?? 0) > (stage?.x ?? 0) ? "right" : "left", locale).toBe(side);
        }

        await page.goto("/ar/gallery");
        const gallery = example(page, "ProductGallery");
        await gallery.getByRole("button", { name: "صورة ٢ من ٥" }).click();
        const opener = gallery.getByRole("button", { name: /^اعرضي الصورة كاملة/ });
        await opener.click();
        const viewer = page.locator(".yarl__root");
        await expect(viewer).toBeVisible();
        await expect(viewer).toHaveCSS("direction", "rtl");
        await expect(viewer.getByRole("button", { name: "تكبير" })).toBeVisible();
        await page.keyboard.press("Escape");
        await expect(viewer).toBeHidden();
        await expect(opener).toBeFocused();
      });
    });
  });
}
