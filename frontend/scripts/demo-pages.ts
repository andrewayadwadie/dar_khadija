/** Where the shop to look at runs. It has to be the production build: "next dev" weighs far more. */
export const shop = process.env.SHOP_URL ?? "http://localhost:3000";

/** The first Arabic address in a part of the sitemap, such as that of the demo shop's first category. */
async function firstOf(part: "categories" | "products-1", needed: string) {
  const answer = await fetch(new URL(`/sitemap/${part}.xml`, shop));
  const found = answer.ok && /<loc>([^<]+)<\/loc>/.exec(await answer.text())?.[1];
  if (!found) throw new Error(`The shop has no ${needed}. Fill it with "pnpm demo-shop".`);
  return new URL(found).pathname;
}

export const demoCategory = () => firstOf("categories", "category");
export const demoProduct = () => firstOf("products-1", "product");
