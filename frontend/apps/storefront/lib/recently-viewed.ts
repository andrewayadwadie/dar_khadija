/**
 * The products this device opened, newest first (007 "Recently viewed"). Only ids are kept, on this device only;
 * the cards are read fresh from the API, so a hidden or deleted product simply does not come back. Not cart or
 * favourites, so it is not part of `ShopStore`. What is stored is treated as untrusted: anything else is dropped.
 */
export const RECENTLY_VIEWED_KEY = "dk-recently-viewed";

/** Also the most ids GET /products/cards takes. */
export const RECENTLY_VIEWED_LIMIT = 12;

const isProductId = (value: unknown): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value > 0;

/** The stored list, or an empty one for anything this module did not write. */
export function parseRecentlyViewed(raw: string | null): number[] {
  if (!raw) return [];
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(value)) return [];
  return [...new Set(value.filter(isProductId))].slice(0, RECENTLY_VIEWED_LIMIT);
}

/** The list after opening `id`: it moves to the front, once, and the oldest falls off past the limit. */
export function rememberViewed(list: readonly number[], id: number): number[] {
  return [id, ...list.filter((other) => other !== id)].slice(0, RECENTLY_VIEWED_LIMIT);
}

function browserStorage(): Storage | undefined {
  try {
    return typeof window === "undefined" ? undefined : window.localStorage;
  } catch {
    // Storage can be switched off, and reading the property then throws.
    return undefined;
  }
}

const listeners = new Set<() => void>();

/** The stored text as it is, for `useSyncExternalStore` (a string, so equal lists compare equal). */
export function readRecentlyViewedRaw(storage = browserStorage()): string | null {
  try {
    return storage?.getItem(RECENTLY_VIEWED_KEY) ?? null;
  } catch {
    return null;
  }
}

/** Calls `listener` after a product is recorded here or in another tab. */
export function subscribeRecentlyViewed(listener: () => void) {
  listeners.add(listener);
  const fromOtherTab = (event: StorageEvent) => {
    if (event.key === RECENTLY_VIEWED_KEY || event.key === null) listener();
  };
  window.addEventListener("storage", fromOtherTab);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", fromOtherTab);
  };
}

/**
 * Records the product on the page and returns the others she opened before it, newest first. A browser that
 * will not store still gets the earlier list.
 */
export function recordRecentlyViewed(id: number, storage = browserStorage()): number[] {
  if (!storage) return [];
  const saved = parseRecentlyViewed(readRecentlyViewedRaw(storage));
  try {
    storage.setItem(RECENTLY_VIEWED_KEY, JSON.stringify(rememberViewed(saved, id)));
  } catch {
    // Full or private storage: the row still shows what was there.
  }
  for (const listener of listeners) listener();
  return saved.filter((other) => other !== id);
}

/** Forgets them, when she leaves her account on this device. */
export function clearRecentlyViewed(storage = browserStorage()) {
  try {
    storage?.removeItem(RECENTLY_VIEWED_KEY);
  } catch {
    // Storage that cannot be written holds nothing either.
  }
  for (const listener of listeners) listener();
}
