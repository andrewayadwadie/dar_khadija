import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createLocalShopStore, SHOP_STORAGE_KEY } from "./localShopStore";

beforeEach(() => localStorage.clear());
afterEach(() => vi.restoreAllMocks());

it("remembers favourites and adds quantities of the same variant across reloads", async () => {
  const shop = createLocalShopStore();
  shop.favourites.toggle(12);
  shop.cart.add(8, 2);
  shop.cart.add(8, 3);
  await Promise.resolve();

  const restored = createLocalShopStore();
  expect(restored.favourites.ids()).toEqual([12]);
  expect(restored.favourites.has(12)).toBe(true);
  expect(restored.cart.count()).toBe(5);
  expect(JSON.parse(localStorage.getItem(SHOP_STORAGE_KEY) ?? "{}").cart).toEqual({ 8: 5 });
});

it.each(["{", '{"version":0}', '{"version":1,"favourites":[0],"cart":{"4":-2}}'])(
  "starts empty and remains writable with invalid persisted data %s",
  async (data) => {
    localStorage.setItem(SHOP_STORAGE_KEY, data);
    const shop = createLocalShopStore();
    expect(shop.favourites.ids()).toEqual([]);
    expect(shop.cart.count()).toBe(0);
    shop.favourites.toggle(7);
    await Promise.resolve();
    expect(createLocalShopStore().favourites.ids()).toEqual([7]);
  },
);

it("updates both subscriptions on a storage event from another tab", () => {
  const shop = createLocalShopStore();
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
  const shop = createLocalShopStore();
  shop.favourites.toggle(6);
  shop.favourites.toggle(6);
  expect(shop.favourites.has(6)).toBe(false);
  shop.favourites.toggle(6);
  expect(shop.favourites.has(6)).toBe(true);
  await Promise.resolve();
  expect(write).toHaveBeenCalledOnce();
  expect(createLocalShopStore().favourites.ids()).toEqual([6]);
});

it("preserves a different tab's changes while writing the last local favourite choice", async () => {
  const shop = createLocalShopStore();
  shop.favourites.toggle(6);
  localStorage.setItem(SHOP_STORAGE_KEY, '{"version":1,"favourites":[6,8],"cart":{"3":2}}');
  await Promise.resolve();
  expect(shop.favourites.ids()).toEqual([6, 8]);
  expect(shop.cart.count()).toBe(2);
});

it("does not read or write browser storage on the server", () => {
  const read = vi.spyOn(Storage.prototype, "getItem");
  const write = vi.spyOn(Storage.prototype, "setItem");
  vi.stubGlobal("window", undefined);
  try {
    const shop = createLocalShopStore();
    shop.favourites.toggle(1);
    shop.cart.add(3, 1);
    expect(shop.favourites.ids()).toEqual([]);
    expect(shop.cart.count()).toBe(0);
    expect(read).not.toHaveBeenCalled();
    expect(write).not.toHaveBeenCalled();
  } finally {
    vi.unstubAllGlobals();
  }
});
