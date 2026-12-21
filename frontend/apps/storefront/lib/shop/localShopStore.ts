import type { ShopStore } from "./shopStore";

export const SHOP_STORAGE_KEY = "dk-shop";
const version = 1;

type ShopData = {
  version: typeof version;
  favourites: number[];
  cart: Record<number, number>;
};

type Change = (data: ShopData) => ShopData;

const empty: ShopData = { version, favourites: [], cart: {} };

function positiveInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0;
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function decode(raw: string | null): ShopData {
  try {
    const data: unknown = raw === null ? null : JSON.parse(raw);
    if (
      !record(data) ||
      data.version !== version ||
      !Array.isArray(data.favourites) ||
      !data.favourites.every(positiveInteger) ||
      !record(data.cart)
    )
      return empty;

    const entries = Object.entries(data.cart);
    const cart: Record<number, number> = {};
    let total = 0;
    for (const [key, quantity] of entries) {
      const id = Number(key);
      if (!positiveInteger(id) || String(id) !== key || !positiveInteger(quantity)) return empty;
      total += quantity;
      if (!Number.isSafeInteger(total)) return empty;
      cart[id] = quantity;
    }
    return { version, favourites: [...new Set(data.favourites)], cart };
  } catch {
    return empty;
  }
}

function total(data: ShopData) {
  return Object.values(data.cart).reduce((sum, quantity) => sum + quantity, 0);
}

export function createLocalShopStore(
  browser = typeof window === "undefined" ? undefined : window,
): ShopStore {
  function read() {
    try {
      return browser ? decode(browser.localStorage.getItem(SHOP_STORAGE_KEY)) : undefined;
    } catch {
      return undefined;
    }
  }

  let data = read() ?? empty;
  const listeners = new Set<() => void>();
  let pending: Change[] = [];

  function notify() {
    for (const listener of listeners) listener();
  }

  // Reapply this tab's queued edits to the latest saved data so a change in another tab is not
  // overwritten by an older copy. Only flush once after a batch of optimistic changes.
  function flush() {
    const saved = read();
    if (saved) data = pending.reduce((state, change) => change(state), saved);
    pending = [];
    try {
      browser?.localStorage.setItem(SHOP_STORAGE_KEY, JSON.stringify(data));
    } catch {
      // The shop still works in memory when storage is blocked or full.
    }
    notify();
  }

  function edit(change: Change) {
    if (!browser) return;
    const next = change(data);
    if (next === data) return;
    if (pending.length === 0) queueMicrotask(flush);
    pending.push(change);
    data = next;
    notify();
  }

  function sync(event: StorageEvent) {
    if (event.key !== SHOP_STORAGE_KEY && event.key !== null) return;
    const saved = read();
    if (!saved) return;
    data = pending.reduce((state, change) => change(state), saved);
    notify();
  }

  return {
    favourites: {
      ids: () => data.favourites,
      has: (id) => data.favourites.includes(id),
      toggle: (id) => {
        if (!positiveInteger(id)) return;
        const save = !data.favourites.includes(id);
        edit((state) => {
          if (state.favourites.includes(id) === save) return state;
          return {
            ...state,
            favourites: save
              ? [...state.favourites, id]
              : state.favourites.filter((saved) => saved !== id),
          };
        });
      },
    },
    cart: {
      count: () => total(data),
      add: (id, quantity) => {
        if (!positiveInteger(id) || !positiveInteger(quantity)) return;
        edit((state) =>
          Number.isSafeInteger(total(state) + quantity)
            ? { ...state, cart: { ...state.cart, [id]: (state.cart[id] ?? 0) + quantity } }
            : state,
        );
      },
    },
    subscribe: (listener) => {
      if (listeners.size === 0) browser?.addEventListener("storage", sync);
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0) browser?.removeEventListener("storage", sync);
      };
    },
  };
}
