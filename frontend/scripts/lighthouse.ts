import { launch } from "chrome-launcher";
import lighthouse, { type Result } from "lighthouse";
import { demoCategory, demoProduct, shop } from "./demo-pages.ts";

/**
 * Three pages of the demo shop as a phone sees them (016, plan.md, Budgets). The first run only warms up the server and
 * its pictures. Of the others the median counts, because one run alone can be slow by chance.
 */
const RUNS = 3;
const LEAST = { performance: 90, accessibility: 95, seo: 100 } as const;
const MOST_SHIFT = 0;

type Category = keyof typeof LEAST;
const categories = Object.keys(LEAST) as Category[];

const median = (values: number[]) =>
  values.toSorted((a, b) => a - b)[Math.floor(values.length / 2)] ?? Number.NaN;

async function look(address: string, port: number): Promise<Result> {
  const result = await lighthouse(address, { port, onlyCategories: categories, logLevel: "error" });
  if (!result || result.lhr.runtimeError)
    throw new Error(`${address}: ${result?.lhr.runtimeError?.message ?? "no result"}`);
  return result.lhr;
}

const chrome = await launch({
  // The runner of CI allows no sandbox and has little shared memory.
  chromeFlags: [
    "--headless=new",
    ...(process.env.CI ? ["--no-sandbox", "--disable-dev-shm-usage"] : []),
  ],
});
const rows: Record<string, unknown>[] = [];
const failures: string[] = [];
try {
  for (const path of ["/ar", await demoCategory(), await demoProduct()]) {
    const address = new URL(path, shop).href;
    await look(address, chrome.port);
    const runs: Result[] = [];
    for (let run = 0; run < RUNS; run++) runs.push(await look(address, chrome.port));

    const value = (id: string) => median(runs.map(({ audits }) => audits[id]?.numericValue ?? 0));
    const scores = Object.fromEntries(
      categories.map((id) => [
        id,
        median(runs.map((run) => Math.round((run.categories[id]?.score ?? 0) * 100))),
      ]),
    ) as Record<Category, number>;
    const shift = Math.max(
      ...runs.map(({ audits }) => audits["cumulative-layout-shift"]?.numericValue ?? 0),
    );
    rows.push({
      page: decodeURI(path),
      ...scores,
      shift: Number(shift.toFixed(4)),
      "largest paint (ms)": Math.round(value("largest-contentful-paint")),
      "blocked (ms)": Math.round(value("total-blocking-time")),
    });

    const low = categories.filter((id) => scores[id] < LEAST[id]);
    for (const id of low) failures.push(`${path}: ${id} ${scores[id]}, at least ${LEAST[id]}`);
    if (shift > MOST_SHIFT) failures.push(`${path}: the layout shifts by ${shift.toFixed(4)}`);
    // What costs points, so that nobody has to run it again to know.
    const [last] = runs.slice(-1);
    for (const id of low)
      for (const { id: audit, weight } of last?.categories[id]?.auditRefs ?? []) {
        const { score, title, displayValue } = last?.audits[audit] ?? {};
        if (weight > 0 && score !== null && score !== undefined && score < 0.9)
          failures.push(`    ${title} ${displayValue ?? ""}`.trimEnd());
      }
  }
} finally {
  chrome.kill();
}
console.table(rows);
if (failures.length > 0) {
  console.error(`::error::Lighthouse is below its limits.\n${failures.join("\n")}`);
  process.exitCode = 1;
}
