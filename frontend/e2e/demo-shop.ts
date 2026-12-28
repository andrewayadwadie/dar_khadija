import { expect, type Page, test } from "@playwright/test";
import type { components } from "../packages/api-client/src/schema";
import { addProductPicture, api, makeCategory, makeProduct, png, read } from "./support/catalog";
import { asOwner, saveStore, STORE } from "./support/contact";
import { publishPage } from "./support/pages";
import { deliverToTwo } from "./support/shipping";

type Schemas = components["schemas"];

/** Fills an empty shop and leaves it so. It is run by playwright.demo.config.ts, never with the tests. */
const shelves = [
  { ar: "فساتين", en: "Dresses", piece: { ar: "فستان كتان", en: "Linen dress" }, price: 1450 },
  { ar: "عبايات", en: "Abayas", piece: { ar: "عباية كريب", en: "Crepe abaya" }, price: 1890 },
  { ar: "حقائب", en: "Bags", piece: { ar: "حقيبة جلد", en: "Leather bag" }, price: 980 },
];
const PIECES = 6;

/** Folds of cloth with a little grain, so that the file weighs as much as a photo and not as much as a drawing. */
const photo = (seed: number) =>
  png(900, 1200, (x, y) => {
    const fold = Math.sin(x / 37 + seed + Math.sin(y / 190) * 2) * 22 + Math.sin(y / 260) * 18;
    const grain = ((x * 73 + y * 151 + ((x * y) % 97)) % 13) - 6;
    const light = fold + grain;
    return [
      Math.round(172 + light + ((seed * 17) % 40)),
      Math.round(120 + light),
      Math.round(136 + light + ((seed * 29) % 50)),
    ] as const;
  });

/** Two colours in three sizes, which puts the whole choice on the product page. */
async function addVariants(owner: Page, id: number) {
  const colors = await read<Schemas["LookupView"][]>(owner, "/lookups/colors");
  const sizes = await read<Schemas["LookupView"][]>(owner, "/lookups/sizes");
  const colorIds = colors
    .filter(({ isActive }) => isActive)
    .slice(0, 2)
    .map((color) => color.id);
  const sizeIds = sizes
    .filter(
      ({ code, group, isActive }) =>
        isActive && group === "Clothing" && ["S", "M", "L"].includes(code ?? ""),
    )
    .map((size) => size.id);
  const { rowVersion } = await read<Schemas["ProductView"]>(owner, `/products/${id}`);
  const saved = await api(owner, "PUT", `/products/${id}/variants`, {
    rowVersion,
    colorIds,
    sizeIds,
    rows: colorIds.flatMap((colorId) =>
      sizeIds.map((sizeId) => ({ colorId, sizeId, sku: null, stockQuantity: 20, isActive: true })),
    ),
  });
  expect(saved.ok(), await saved.text()).toBe(true);
}

test("the demo shop", async ({ browser }) => {
  test.setTimeout(240_000);
  await deliverToTwo(browser);
  await asOwner(browser, async (owner) => {
    await saveStore(owner, STORE);

    await publishPage(owner, "about");
    for (const [place, { ar, en, piece, price }] of shelves.entries()) {
      const shelf = await makeCategory(owner, ar, en, true);
      for (let number = 1; number <= PIECES; number++) {
        const id = await makeProduct(
          owner,
          shelf,
          { ar: `${piece.ar} ${number}`, en: `${piece.en} ${number}` },
          { stock: 20, price, compareAtPrice: number % 3 ? null : price + 300 },
        );
        await addVariants(owner, id);
        for (const side of [0, 1])
          await addProductPicture(owner, id, photo(place * PIECES + number + side * 0.7));
        const published = await api(owner, "POST", `/products/${id}/publish`);
        expect(published.ok(), await published.text()).toBe(true);
      }
    }
  });
});
