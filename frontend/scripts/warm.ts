/**
 * Fills the pages of a storefront that has just started, before Caddy sends anybody to it (016, "Release"). Its image was
 * built without a shop behind it, so its first pages are empty. Runs beside the server, inside its container:
 *   node scripts/warm.ts
 */
import { createHmac } from "node:crypto";
import { type Tag, pageKeys, policyKeys } from "../apps/storefront/lib/tags.ts";

const address = `http://127.0.0.1:${process.env.PORT ?? "3000"}`;

/** Every kind of data the shop keeps. A page about one category or product is not drawn before somebody asks for it. */
const tags: Tag[] = [
  "settings",
  "home",
  "catalog",
  "best-sellers",
  "reviews",
  ...pageKeys.map((key) => `content:${key}` as const),
];

const pages = [
  ...["ar", "en"].flatMap((locale) =>
    ["", "/new", "/best-sellers", "/reviews", "/contact", "/about"]
      .concat(policyKeys.map((key) => `/policies/${key}`))
      .map((page) => `/${locale}${page}`),
  ),
  "/sitemap.xml",
  "/robots.txt",
];

async function ask(path: string, init?: RequestInit) {
  const answer = await fetch(address + path, {
    ...init,
    redirect: "manual",
    signal: AbortSignal.timeout(30_000),
  });
  await answer.arrayBuffer();
  return answer.status;
}

/** The same call that the API makes after a change (StorefrontRevalidator.cs). */
async function clear() {
  const secret = process.env.REVALIDATION_SECRET;
  if (!secret) throw new Error("REVALIDATION_SECRET is not set.");
  const body = JSON.stringify({ tags });
  const timestamp = Math.floor(Date.now() / 1000).toString();
  const signature = createHmac("sha256", secret).update(`${timestamp}.${body}`).digest("hex");
  const status = await ask("/api/revalidate", {
    method: "POST",
    headers: { "X-Dk-Timestamp": timestamp, "X-Dk-Signature": signature },
    body,
  });
  if (status !== 204) throw new Error(`The storefront did not clear its copies: ${status}.`);
}

await clear();
// Twice: the first time a page is drawn, the second time it has to come from the copy.
for (const round of [1, 2]) {
  for (const page of pages) {
    const status = await ask(page);
    // A page that the Owner has not published yet is not found, and that is right.
    if (status !== 200 && status !== 404) throw new Error(`${page} answers ${status} (${round}).`);
  }
}
console.log(`${pages.length} pages are ready.`);
