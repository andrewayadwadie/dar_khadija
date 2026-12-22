import type { AddOutcome, ShopStore, ValidateLine } from "./shopStore";

export const SHOP_STORAGE_KEY = "dk-shop";
const LOCK_NAME = "dk-shop-cart";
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

/** Runs one bag add at a time: read the line, ask the server, write the approved total. */
type Exclusive = <T>(work: () => Promise<T>) => Promise<T>;

// Without the Web Locks API, adds in this page still queue behind each other.
let queue: Promise<unknown> = Promise.resolve();
const inThisPage: Exclusive = (work) => {
  const run = queue.then(work, work);
  queue = run.catch(() => undefined);
  return run;
};

/** One lock for every tab of the shop, so two tabs cannot both approve a line against the same total. */
function acrossTabs(browser: Window | undefined): Exclusive {
  const locks = browser?.navigator?.locks;
  return locks ? (work) => locks.request(LOCK_NAME, work) : inThisPage;
}

export interface LocalShopOptions {
  /** The server check before each add (lib/shop/validateLine.ts in the browser). */
  validate: ValidateLine;
  browser?: Window | undefined;
  exclusive?: Exclusive;
}

export function createLocalShopStore({
  validate,
  browser = typeof window === "undefined" ? undefined : window,
  exclusive = acrossTabs(browser),
}: LocalShopOptions): ShopStore {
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
    if (pending.length === 0) return;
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

  /** The latest saved state with this tab's unsaved edits on top. */
  function latest() {
    const saved = read();
    return saved ? pending.reduce((state, change) => change(state), saved) : data;
  }

  /** Writes one change now, on top of the latest saved state, instead of after the batch. */
  function commit(change: Change) {
    data = change(latest());
    pending = [];
    try {
      browser?.localStorage.setItem(SHOP_STORAGE_KEY, JSON.stringify(data));
    } catch {
      // As in flush.
    }
    notify();
  }

  async function add(productId: number, variantId: number, quantity: number): Promise<AddOutcome> {
    if (!browser) return "failed";
    return exclusive(async () => {
      const state = latest();
      const before = state.cart[variantId] ?? 0;
      const line = before + quantity;
      if (!Number.isSafeInteger(total(state) + quantity)) return "refused";
      let verdict;
      try {
        verdict = await validate(productId, variantId, line);
      } catch {
        return "failed";
      }
      if (verdict !== "approved") return verdict;
      // Exactly the approved total: another tab waits on the same lock, so the line is still `before`.
      commit((current) => ({ ...current, cart: { ...current.cart, [variantId]: line } }));
      return "added";
    });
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
      quantityOf: (variantId) => data.cart[variantId] ?? 0,
      add: async ({ productId, variantId, quantity }) =>
        [productId, variantId, quantity].every(positiveInteger)
          ? add(productId, variantId, quantity)
          : "refused",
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
