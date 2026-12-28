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

/**
 * The same, watched from the first paint on, for a page with steps. Before opening it. A dialog that grows with what
 * she reads in it does not count: the page behind it stays where it is.
 */
export async function watchShifts(page: Page) {
  await page.addInitScript(() => {
    const seen = { shift: 0 };
    Object.assign(window, { seen });
    const inDialog = ({ node }: { node?: Node | null }) =>
      Boolean((node instanceof Element ? node : node?.parentElement)?.closest("dialog"));
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries() as (PerformanceEntry & {
        value: number;
        hadRecentInput: boolean;
        sources: { node?: Node | null }[];
      })[])
        if (!entry.hadRecentInput && !(entry.sources.length > 0 && entry.sources.every(inDialog)))
          seen.shift += entry.value;
    }).observe({ type: "layout-shift", buffered: true });
  });
  return () => page.evaluate(() => (window as unknown as { seen: { shift: number } }).seen.shift);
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
