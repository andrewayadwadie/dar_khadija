import type { Page } from "@playwright/test";

/** Layout shifts since the page loaded, without those that follow a click or a key. */
export async function layoutShift(page: Page) {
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

const GAP = 80;

/**
 * Answers these requests of the dashboard one after the other, so that each card arrives alone: in the order of the
 * list, or from its end. `order` may change between two loads. Anything else is answered at once.
 * @param after how long the first of them waits, in milliseconds.
 */
export async function answerOneByOne(page: Page, paths: readonly string[], { after = 0 } = {}) {
  const turn: { order: "downwards" | "upwards" } = { order: "downwards" };
  await page.route("**/api/v1/admin/**", async (route) => {
    const at = paths.findIndex((path) => route.request().url().includes(path));
    if (at >= 0) {
      const place = turn.order === "downwards" ? at + 1 : paths.length - at;
      await new Promise((done) => setTimeout(done, after + place * GAP));
    }
    // To the real API, or to an answer that the test pretends.
    await route.fallback();
  });
  return turn;
}
