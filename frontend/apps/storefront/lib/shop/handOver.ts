import type { Api, components } from "@dar-khadija/api-client";

/** Where 006 to 008 kept her favourites and bag, before the server did. */
export const OLD_SHOP_KEY = "dk-shop";

type OldLists = components["schemas"]["ImportLists"];

/** What the API can read as an id or a quantity. */
const MAX_INTEGER = 2 ** 31 - 1;

/** Far more than the server keeps, and always small enough for it to accept. */
const MAX_FAVOURITES = 200;
const MAX_LINES = 100;

function positiveInteger(value: unknown): value is number {
  return Number.isInteger(value) && (value as number) > 0 && (value as number) <= MAX_INTEGER;
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Anyone can change what a browser stores, so one wrong value drops the whole copy. */
function decode(entry: string): OldLists | undefined {
  try {
    const data: unknown = JSON.parse(entry);
    if (
      !record(data) ||
      data.version !== 1 ||
      !Array.isArray(data.favourites) ||
      !data.favourites.every(positiveInteger) ||
      !record(data.cart)
    )
      return undefined;

    const cart: OldLists["cart"] = [];
    for (const [key, quantity] of Object.entries(data.cart)) {
      const variantId = Number(key);
      if (!positiveInteger(variantId) || String(variantId) !== key || !positiveInteger(quantity))
        return undefined;
      cart.push({ variantId, quantity });
    }
    const favorites = [...new Set(data.favourites)].slice(-MAX_FAVOURITES);
    if (favorites.length === 0 && cart.length === 0) return undefined;
    return { favorites, cart: cart.slice(0, MAX_LINES) };
  } catch {
    return undefined;
  }
}

/**
 * Gives the server the lists an older version of the shop kept in this browser (009, FR-011), once: the copy
 * goes after a good answer, which is her state now. Undefined when there was nothing to send or it did not
 * arrive; then the copy waits for the next read.
 */
export async function handOver(api: Api, browser: Window) {
  try {
    const entry = browser.localStorage.getItem(OLD_SHOP_KEY);
    if (entry === null) return undefined;
    const body = decode(entry);
    const answer = body && (await api.POST("/api/v1/shopper/import", { body }));
    browser.localStorage.removeItem(OLD_SHOP_KEY);
    return answer?.data;
  } catch {
    return undefined;
  }
}
