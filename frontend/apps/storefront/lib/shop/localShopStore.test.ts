import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createLocalShopStore, type LocalShopOptions, SHOP_STORAGE_KEY } from "./localShopStore";
import type { LineVerdict } from "./shopStore";

const approveAll = async (): Promise<LineVerdict> => "approved";
const shopStore = (options: Partial<LocalShopOptions> = {}) =>
  createLocalShopStore({ validate: approveAll, ...options });
const line = (variantId: number, quantity: number, productId = 1) => ({
  productId,
  variantId,
  quantity,
});

/** A server with `stock` pieces of every variant: it approves a line total up to that. */
function server(stock: number) {
  return vi.fn(async (_product: number, _variant: number, total: number): Promise<LineVerdict> =>
    total <= stock ? "approved" : "refused",
  );
}

beforeEach(() => localStorage.clear());
afterEach(() => vi.restoreAllMocks());

it("remembers favourites and adds quantities of the same variant across reloads", async () => {
  const shop = shopStore();
  shop.favourites.toggle(12);
  await shop.cart.add(line(8, 2));
  await shop.cart.add(line(8, 3));

  const restored = shopStore();
  expect(restored.favourites.ids()).toEqual([12]);
  expect(restored.favourites.has(12)).toBe(true);
  expect(restored.cart.count()).toBe(5);
  expect(JSON.parse(localStorage.getItem(SHOP_STORAGE_KEY) ?? "{}").cart).toEqual({ 8: 5 });
});

it.each(["{", '{"version":0}', '{"version":1,"favourites":[0],"cart":{"4":-2}}'])(
  "starts empty and remains writable with invalid persisted data %s",
  async (data) => {
    localStorage.setItem(SHOP_STORAGE_KEY, data);
    const shop = shopStore();
    expect(shop.favourites.ids()).toEqual([]);
    expect(shop.cart.count()).toBe(0);
    shop.favourites.toggle(7);
    await Promise.resolve();
    expect(shopStore().favourites.ids()).toEqual([7]);
  },
);

it("updates both subscriptions on a storage event from another tab", () => {
  const shop = shopStore();
  const listen = vi.fn();
  const stop = shop.subscribe(listen);
  localStorage.setItem(SHOP_STORAGE_KEY, '{"version":1,"favourites":[6],"cart":{"3":2}}');
  window.dispatchEvent(
    new StorageEvent("storage", { key: SHOP_STORAGE_KEY, storageArea: localStorage }),
  );
  expect(listen).toHaveBeenCalledOnce();
  expect(shop.favourites.has(6)).toBe(true);
  expect(shop.cart.count()).toBe(2);
  stop();
});

it("shows rapid toggles immediately and persists only the final state in a single write", async () => {
  const write = vi.spyOn(Storage.prototype, "setItem");
  const shop = shopStore();
  shop.favourites.toggle(6);
  shop.favourites.toggle(6);
  expect(shop.favourites.has(6)).toBe(false);
  shop.favourites.toggle(6);
  expect(shop.favourites.has(6)).toBe(true);
  await Promise.resolve();
  expect(write).toHaveBeenCalledOnce();
  expect(shopStore().favourites.ids()).toEqual([6]);
});

it("preserves a different tab's changes while writing the last local favourite choice", async () => {
  const shop = shopStore();
  shop.favourites.toggle(6);
  localStorage.setItem(SHOP_STORAGE_KEY, '{"version":1,"favourites":[6,8],"cart":{"3":2}}');
  await Promise.resolve();
  expect(shop.favourites.ids()).toEqual([6, 8]);
  expect(shop.cart.count()).toBe(2);
});

it("does not read or write browser storage on the server", async () => {
  const read = vi.spyOn(Storage.prototype, "getItem");
  const write = vi.spyOn(Storage.prototype, "setItem");
  vi.stubGlobal("window", undefined);
  try {
    const shop = shopStore();
    shop.favourites.toggle(1);
    expect(await shop.cart.add(line(3, 1))).toBe("failed");
    expect(shop.favourites.ids()).toEqual([]);
    expect(shop.cart.count()).toBe(0);
    expect(read).not.toHaveBeenCalled();
    expect(write).not.toHaveBeenCalled();
  } finally {
    vi.unstubAllGlobals();
  }
});

it("asks the server about the line's new total, counting what is already in the bag", async () => {
  const validate = server(6);
  const shop = shopStore({ validate });
  expect(await shop.cart.add(line(5, 4, 9))).toBe("added");
  expect(validate).toHaveBeenLastCalledWith(9, 5, 4);

  expect(await shop.cart.add(line(5, 3, 9))).toBe("refused");
  expect(validate).toHaveBeenLastCalledWith(9, 5, 7);
  expect(shop.cart.quantityOf(5)).toBe(4);
  expect(JSON.parse(localStorage.getItem(SHOP_STORAGE_KEY) ?? "{}").cart).toEqual({ 5: 4 });

  expect(await shop.cart.add(line(5, 2, 9))).toBe("added");
  expect(shop.cart.count()).toBe(6);
});

it.each([
  ["refused", async (): Promise<LineVerdict> => "refused"],
  ["gone", async (): Promise<LineVerdict> => "gone"],
  ["failed", async (): Promise<LineVerdict> => Promise.reject(new TypeError("Failed to fetch"))],
] as const)("leaves the bag unchanged when the add is %s", async (outcome, validate) => {
  localStorage.setItem(SHOP_STORAGE_KEY, '{"version":1,"favourites":[],"cart":{"5":2}}');
  const shop = shopStore({ validate });
  const listen = vi.fn();
  shop.subscribe(listen);
  const write = vi.spyOn(Storage.prototype, "setItem");

  expect(await shop.cart.add(line(5, 1))).toBe(outcome);
  expect(shop.cart.quantityOf(5)).toBe(2);
  expect(write).not.toHaveBeenCalled();
  expect(listen).not.toHaveBeenCalled();
});

it("saves nothing before the server answers", async () => {
  let answer: (verdict: LineVerdict) => void = () => undefined;
  const shop = shopStore({ validate: () => new Promise((resolve) => (answer = resolve)) });
  const adding = shop.cart.add(line(5, 2));
  await Promise.resolve();
  expect(shop.cart.count()).toBe(0);
  answer("approved");
  expect(await adding).toBe("added");
  expect(shop.cart.count()).toBe(2);
});

it("lets two tabs add to one line one after the other, so both cannot pass the stock", async () => {
  const validate = server(6);
  const first = shopStore({ validate });
  const second = shopStore({ validate });

  const outcomes = await Promise.all([first.cart.add(line(5, 4)), second.cart.add(line(5, 3))]);

  expect(outcomes).toEqual(["added", "refused"]);
  expect(validate.mock.calls.map(([, , total]) => total)).toEqual([4, 7]);
  expect(createLocalShopStore({ validate }).cart.quantityOf(5)).toBe(4);
});

it("builds on a line another tab saved while this one was open", async () => {
  const validate = server(6);
  const shop = shopStore({ validate });
  localStorage.setItem(SHOP_STORAGE_KEY, '{"version":1,"favourites":[3],"cart":{"5":5}}');

  expect(await shop.cart.add(line(5, 2))).toBe("refused");
  expect(validate).toHaveBeenLastCalledWith(1, 5, 7);
  expect(await shop.cart.add(line(5, 1))).toBe("added");
  expect(JSON.parse(localStorage.getItem(SHOP_STORAGE_KEY) ?? "{}")).toEqual({
    version: 1,
    favourites: [3],
    cart: { 5: 6 },
  });
});

it("keeps a favourite saved in the same moment as an add", async () => {
  const shop = shopStore();
  shop.favourites.toggle(4);
  expect(await shop.cart.add(line(5, 1))).toBe("added");
  await Promise.resolve();
  const restored = shopStore();
  expect(restored.favourites.ids()).toEqual([4]);
  expect(restored.cart.count()).toBe(1);
});

it("refuses nonsense without asking the server", async () => {
  const validate = server(6);
  const shop = shopStore({ validate });
  expect(await shop.cart.add(line(5, 0))).toBe("refused");
  expect(await shop.cart.add(line(-1, 1))).toBe("refused");
  expect(await shop.cart.add({ productId: 0, variantId: 5, quantity: 1 })).toBe("refused");
  expect(validate).not.toHaveBeenCalled();
});

it("uses the browser's lock across tabs when it has one", async () => {
  const request = vi.fn((_name: string, work: () => Promise<unknown>) => work());
  vi.stubGlobal("navigator", { ...navigator, locks: { request } });
  try {
    const shop = shopStore();
    expect(await shop.cart.add(line(5, 1))).toBe("added");
    expect(request).toHaveBeenCalledWith("dk-shop-cart", expect.any(Function));
  } finally {
    vi.unstubAllGlobals();
  }
});
