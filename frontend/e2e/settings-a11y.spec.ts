import { expect, type Page, test } from "@playwright/test";
import { expectAccessible, expectToFitEveryWidth } from "./support/admins";
import { dashboardUrl, signIn } from "./support/dashboard";

/**
 * T063, on the real API. The other settings specs check each tab in Arabic, light and dark. These add
 * English, the search tab and the audit log, the keyboard, and that the storefront pages of 003 do not move
 * while they load.
 */
const tabs = [
  "contact",
  "pages",
  "pages/about",
  // No spec publishes it, so both languages show "Incomplete": the widest language bar.
  "pages/privacy",
  "shipping",
  "announcement",
  "home-sections",
  "seo",
] as const;

test.beforeEach(async ({ page }) => {
  await signIn(page);
});

for (const colorScheme of ["light", "dark"] as const) {
  test(`every settings tab in English is accessible and fits, ${colorScheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    for (const tab of tabs) {
      await page.setViewportSize({ width: 1280, height: 900 });
      await page.goto(`${dashboardUrl}/en/settings/store/${tab}`);
      await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expect(page.getByRole("status").filter({ hasText: /^Loading/ })).toHaveCount(0);
      await expectAccessible(page);
      await expectToFitEveryWidth(page);
      await page.setViewportSize({ width: 390, height: 844 });
      await expectAccessible(page);
    }
  });
}

test("the search tab and the audit log are accessible in Arabic, dark", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
  for (const path of ["/ar/settings/store/seo", "/ar/settings/audit-log"]) {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(`${dashboardUrl}${path}`);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expectAccessible(page);
    await expectToFitEveryWidth(page);
  }
});

/** The names of the controls that Tab reaches, in order, until it leaves the main content. */
async function tabStops(page: Page, count: number) {
  const names: string[] = [];
  for (let step = 0; step < count; step++) {
    await page.keyboard.press("Tab");
    const stop = await page.evaluate(() => {
      const element = document.activeElement as HTMLInputElement | null;
      if (!element || element === document.body) return null;
      const box = element.getBoundingClientRect();
      // A text field shows its ring on the box around it (focus-within).
      const ringed = [element, element.parentElement, element.parentElement?.parentElement].some(
        (each) => each && getComputedStyle(each).outlineStyle !== "none",
      );
      return {
        name:
          element.getAttribute("aria-label") ??
          (element.labels?.[0]?.textContent || element.textContent || "").trim(),
        visible: box.width > 0 && box.height > 0,
        ring: ringed,
      };
    });
    if (!stop) break;
    expect(stop.visible, `stop ${step} (${stop.name}) is visible`).toBe(true);
    expect(stop.ring, `stop ${step} (${stop.name}) shows focus`).toBe(true);
    names.push(stop.name);
  }
  return names;
}

test("the keyboard reaches the announcement form with a visible focus", async ({ page }) => {
  await page.goto(`${dashboardUrl}/ar/settings/store/announcement`);
  await expect(page.getByLabel("النص بالعربي")).toBeVisible();
  await page.getByLabel("النص بالعربي").focus();
  const names = await tabStops(page, 6);
  expect(names.length).toBeGreaterThan(3);
  expect(names.join(" | ")).toContain("النص بالإنجليزي");
});

/** Layout shifts on the page since it loaded, without those that follow a click or a key. */
async function layoutShift(page: Page) {
  return page.evaluate(
    () =>
      new Promise<number>((done) => {
        let total = 0;
        new PerformanceObserver((list) => {
          for (const entry of list.getEntries() as (PerformanceEntry & {
            value: number;
            hadRecentInput: boolean;
          })[]) {
            if (!entry.hadRecentInput) total += entry.value;
          }
        }).observe({ type: "layout-shift", buffered: true });
        setTimeout(() => done(total), 1500);
      }),
  );
}

test("the storefront pages of 003 do not move while they load", async ({ page }) => {
  test.setTimeout(180_000);
  // Showing the announcement bar and home sections is feature 005: here the footer, about and policies.
  for (const reducedMotion of ["reduce", "no-preference"] as const) {
    await page.emulateMedia({ reducedMotion });
    for (const path of ["/ar", "/en", "/ar/about", "/en/about", "/ar/policies/delivery"]) {
      for (const size of [
        { width: 390, height: 844 },
        { width: 1440, height: 900 },
      ]) {
        await page.setViewportSize(size);
        const response = await page.goto(path);
        // A page that was never published on this database is a 404, which must not move either.
        expect([200, 404]).toContain(response?.status());
        // Scrolled by script: the footer fades in with Reveal and is never "stable" to Playwright.
        await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
        expect(await layoutShift(page), `${path} ${size.width}px ${reducedMotion}`).toBeLessThan(
          0.01,
        );
        if (reducedMotion === "reduce") await expectAccessible(page);
      }
    }
  }
});
