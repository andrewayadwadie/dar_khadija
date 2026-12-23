import { createApi } from "@dar-khadija/api-client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { fakeShopApi, refusals } from "./fakeShopApi";
import { handOver, OLD_SHOP_KEY } from "./handOver";

const send = () => handOver(createApi(window.location.origin), window);

beforeEach(() => localStorage.clear());
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("sends a valid copy once, oldest favourite first, and then removes it", async () => {
  const entry = '{"version":1,"favourites":[6,2,6],"cart":{"3":2,"40":1}}';
  localStorage.setItem(OLD_SHOP_KEY, entry);
  const api = fakeShopApi();
  const release = api.hold("POST /shopper/import");
  const sending = send();
  await vi.waitFor(() => expect(api.calls).toHaveLength(1));
  expect(localStorage.getItem(OLD_SHOP_KEY)).toBe(entry);
  release();

  expect(await sending).toEqual({
    favorites: [2, 6],
    cart: [
      { variantId: 3, quantity: 2 },
      { variantId: 40, quantity: 1 },
    ],
    isCustomer: false,
  });
  expect(api.calls[0]?.body).toEqual({
    favorites: [6, 2],
    cart: [
      { variantId: 3, quantity: 2 },
      { variantId: 40, quantity: 1 },
    ],
  });
  expect(localStorage.getItem(OLD_SHOP_KEY)).toBeNull();
  expect(await send()).toBeUndefined();
  expect(api.calls).toHaveLength(1);
});

it.each([refusals.down, refusals.tooMany, "offline"] as const)(
  "keeps the copy for another time after a bad answer (%o)",
  async (refusal) => {
    localStorage.setItem(OLD_SHOP_KEY, '{"version":1,"favourites":[6],"cart":{}}');
    const api = fakeShopApi();
    api.refuse("POST /shopper/import", refusal);
    expect(await send()).toBeUndefined();
    expect(localStorage.getItem(OLD_SHOP_KEY)).not.toBeNull();
  },
);

it.each([
  "{",
  "null",
  '{"version":2,"favourites":[1],"cart":{}}',
  '{"version":1,"favourites":[0],"cart":{"4":1}}',
  '{"version":1,"favourites":["1"],"cart":{}}',
  '{"version":1,"favourites":[],"cart":{"4":-2}}',
  '{"version":1,"favourites":[],"cart":{"4x":2}}',
  '{"version":1,"favourites":[],"cart":[1]}',
  '{"version":1,"favourites":[3000000000],"cart":{}}',
  '{"version":1,"favourites":[],"cart":{}}',
])("removes a broken or empty copy without a call: %s", async (entry) => {
  localStorage.setItem(OLD_SHOP_KEY, entry);
  const api = fakeShopApi();
  expect(await send()).toBeUndefined();
  expect(api.calls).toEqual([]);
  expect(localStorage.getItem(OLD_SHOP_KEY)).toBeNull();
});

it("keeps the newest favourites of a copy that is too long to send", async () => {
  const favourites = Array.from({ length: 500 }, (_, index) => index + 1);
  const cart = Object.fromEntries(favourites.map((id) => [id, 1]));
  localStorage.setItem(OLD_SHOP_KEY, JSON.stringify({ version: 1, favourites, cart }));
  const api = fakeShopApi();
  await send();
  const body = api.calls[0]?.body as { favorites: number[]; cart: unknown[] };
  expect(body.favorites).toEqual(favourites.slice(-200));
  expect(JSON.stringify(body).length).toBeLessThan(16 * 1024);
});

it("does nothing without a copy, or when the browser's storage is blocked", async () => {
  const api = fakeShopApi();
  expect(await send()).toBeUndefined();
  vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
    throw new DOMException("Blocked", "SecurityError");
  });
  expect(await send()).toBeUndefined();
  expect(api.calls).toEqual([]);
});
