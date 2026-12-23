import { expect, type Locator, type Page } from "@playwright/test";

/** Tab and Shift+Tab stay in the open layer, and every stop shows its focus. */
export async function checkTrap(page: Page, layer: Locator, presses: number) {
  await expect
    .poll(() => layer.evaluate((element) => element.contains(document.activeElement)))
    .toBe(true);
  for (const key of ["Tab", "Shift+Tab"])
    for (let index = 0; index < presses; index++) {
      await page.keyboard.press(key);
      const stop = await layer.evaluate((element) => {
        const active = document.activeElement;
        return {
          // A modal layer may hand Tab to the browser's own controls, never to the page behind.
          inside: element.contains(active) || active === document.body,
          at: active?.outerHTML.slice(0, 120),
          outline:
            !active || active === document.body
              ? "browser"
              : // A price thumb's ring cannot be read from outside; the gallery's pictures show it.
                active.matches("input[type=range]")
                ? "thumb"
                : // A text field draws its ring on the frame around it.
                  [active, active.parentElement]
                    .map((each) => (each ? getComputedStyle(each).outlineStyle : "none"))
                    .find((style) => style !== "none"),
        };
      });
      expect(stop.inside, `${key} ${index + 1} left the layer: ${stop.at}`).toBe(true);
      expect(stop.outline, `${key} ${index + 1} has no visible focus: ${stop.at}`).toBeTruthy();
    }
}

/** The names of the controls Tab reaches, each visible and with a focus ring. It ends where Tab leaves the page. */
export async function tabStops(page: Page, count: number) {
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
    expect(stop.name, `stop ${step} has a name`).not.toBe("");
    expect(stop.visible, `stop ${step} (${stop.name}) is visible`).toBe(true);
    expect(stop.ring, `stop ${step} (${stop.name}) shows focus`).toBe(true);
    names.push(stop.name);
  }
  return names;
}
