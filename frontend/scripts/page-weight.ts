import { readFile, writeFile } from "node:fs/promises";
import { gzipSync } from "node:zlib";
import { demoCategory, demoProduct, shop } from "./demo-pages.ts";

/**
 * Adds up the gzipped scripts that the HTML of every kind of page names (016, plan.md, Budgets). It fails when a page is
 * above the limit, and when one grows by more than a tenth against page-weight.json, so that no change takes the last
 * room unnoticed. "pnpm page-weight --save" writes the file anew.
 */
const LIMIT = 265;
const GROWTH = 1.1;
const RECORD = new URL("page-weight.json", import.meta.url);

const pages: Record<string, string> = {
  home: "/ar",
  category: await demoCategory(),
  product: await demoProduct(),
  new: "/ar/new",
  bestSellers: "/ar/best-sellers",
  search: "/ar/search",
  reviews: "/ar/reviews",
  text: "/ar/about",
  contact: "/ar/contact",
  bag: "/ar/cart",
  favourites: "/ar/favorites",
  signIn: "/ar/login",
  checkout: "/ar/checkout",
  confirmation: "/ar/checkout/success/DK-10000",
  account: "/ar/account",
  accountOrders: "/ar/account/orders",
  accountOrder: "/ar/account/orders/DK-10000",
  accountReviews: "/ar/account/reviews",
  accountFavourites: "/ar/account/favorites",
  accountAddresses: "/ar/account/addresses",
};

const sizes = new Map<string, Promise<number>>();

/** Most scripts are on every page. */
function sizeOf(address: string) {
  let size = sizes.get(address);
  if (!size) {
    size = fetch(address).then(async (answer) => {
      if (!answer.ok) throw new Error(`${address} answered ${answer.status}`);
      return gzipSync(Buffer.from(await answer.arrayBuffer()), { level: 9 }).length;
    });
    sizes.set(address, size);
  }
  return size;
}

/** In KB of 1,024 bytes, with one decimal. */
async function weigh(path: string) {
  // The mark of a signed-in customer opens her pages. What they show comes later, from the API.
  const answer = await fetch(new URL(path, shop), {
    headers: { Cookie: "dk_session=1" },
    redirect: "manual",
  });
  if (answer.status !== 200) throw new Error(`${path} answered ${answer.status}`);
  const scripts = new Set(
    [...(await answer.text()).matchAll(/<script\b[^>]*\bsrc="([^"]+)"[^>]*>/g)]
      // Only browsers load it that are too old for modules.
      .filter(([tag]) => !/nomodule/i.test(tag))
      .map(([, address]) => new URL(address ?? "", shop).href),
  );
  if (scripts.size === 0) throw new Error(`${path} names no script`);
  const bytes = await Promise.all([...scripts].map(sizeOf));
  return Math.round((bytes.reduce((sum, size) => sum + size, 0) / 1024) * 10) / 10;
}

const weights: Record<string, number> = {};
for (const [name, path] of Object.entries(pages)) weights[name] = await weigh(path);

if (process.argv.includes("--save")) {
  await writeFile(RECORD, `${JSON.stringify(weights, null, 2)}\n`);
  console.table(weights);
} else {
  const record = JSON.parse(await readFile(RECORD, "utf8")) as Record<string, number>;
  const problemOf = (name: string, weight: number) => {
    const before = record[name];
    if (weight > LIMIT) return `above ${LIMIT} KB`;
    if (before === undefined) return "not in page-weight.json";
    if (weight > before * GROWTH) return "grew by more than 10%";
    return "";
  };
  const rows = Object.entries(weights).map(([page, weight]) => ({
    page,
    before: record[page],
    now: weight,
    problem: problemOf(page, weight),
  }));
  console.table(rows);
  if (rows.some(({ problem }) => problem)) {
    console.error(
      `::error::A page is too heavy (${LIMIT} KB of scripts at most, see page-weight.ts).`,
    );
    process.exitCode = 1;
  }
}
