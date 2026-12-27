import { waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { fakeLine, fakeShopApi, refusals } from "./fakeShopApi";
import { createServerShopStore } from "./serverShopStore";

const countEvent = vi.hoisted(() => vi.fn());
vi.mock("../visits", () => ({ countEvent }));

let stop: () => void = () => {};

/** A store that a page listens to, as the header always does. */
function open() {
  const shop = createServerShopStore();
  const listen = vi.fn();
  stop = shop.subscribe(listen);
  return { shop, listen };
}

const line = (variantId: number, quantity: number, productId = 1) => ({
  productId,
  variantId,
  quantity,
});

beforeEach(() => {
  localStorage.clear();
  countEvent.mockReset();
});
afterEach(() => {
  stop();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("reads both lists once per load, however many parts of the page listen", async () => {
  const api = fakeShopApi({ favourites: [12, 7], cart: { 8: 2, 9: 1 } });
  const { shop, listen } = open();
  const stopHeart = shop.subscribe(vi.fn());
  expect(shop.cart.count()).toBe(0);
  await waitFor(() => expect(shop.cart.count()).toBe(3));
  expect(shop.favourites.ids()).toEqual([12, 7]);
  expect(shop.favourites.has(7)).toBe(true);
  expect(listen).toHaveBeenCalled();
  stopHeart();
  expect(api.log()).toEqual(["GET /shopper"]);
});

it("reads again when she comes back to the page", async () => {
  const api = fakeShopApi({ cart: { 8: 1 } });
  const { shop } = open();
  await waitFor(() => expect(shop.cart.count()).toBe(1));

  api.saved.cart.set(9, 4);
  // Coming back to a tab fires both; one read is enough.
  document.dispatchEvent(new Event("visibilitychange"));
  window.dispatchEvent(new Event("focus"));
  await waitFor(() => expect(shop.cart.count()).toBe(5));
  expect(api.log()).toEqual(["GET /shopper", "GET /shopper"]);
});

it("stops asking once nothing on the page listens", async () => {
  const api = fakeShopApi();
  open();
  await waitFor(() => expect(api.calls).toHaveLength(1));
  stop();
  window.dispatchEvent(new Event("focus"));
  await Promise.resolve();
  expect(api.calls).toHaveLength(1);
});

it("shows no counts after a failed first read and tries again on focus", async () => {
  const api = fakeShopApi({ favourites: [3], cart: { 8: 2 } });
  api.refuse("GET /shopper", refusals.down);
  const { shop } = open();
  await waitFor(() => expect(api.calls).toHaveLength(1));
  await new Promise((resolve) => setTimeout(resolve));
  expect(shop.cart.count()).toBe(0);
  expect(shop.favourites.ids()).toEqual([]);

  window.dispatchEvent(new Event("focus"));
  await waitFor(() => expect(shop.cart.count()).toBe(2));
  expect(shop.favourites.ids()).toEqual([3]);
});

it("keeps the counts she has when a later read fails", async () => {
  const api = fakeShopApi({ cart: { 8: 2 } });
  const { shop } = open();
  await waitFor(() => expect(shop.cart.count()).toBe(2));
  api.refuse("GET /shopper", "offline");
  window.dispatchEvent(new Event("focus"));
  await waitFor(() => expect(api.calls).toHaveLength(2));
  await new Promise((resolve) => setTimeout(resolve));
  expect(shop.cart.count()).toBe(2);
});

it("turns a heart at once and saves it", async () => {
  const api = fakeShopApi({ favourites: [3] });
  const { shop } = open();
  await waitFor(() => expect(shop.favourites.has(3)).toBe(true));

  const saving = shop.favourites.toggle(12);
  expect(shop.favourites.has(12)).toBe(true);
  expect(shop.favourites.ids()).toEqual([12, 3]);
  expect(await saving).toBe("done");

  const removing = shop.favourites.toggle(3);
  expect(shop.favourites.ids()).toEqual([12]);
  expect(await removing).toBe("done");
  expect(api.saved.favourites).toEqual([12]);
  expect(api.log().slice(1)).toEqual(["PUT /favorites/12", "DELETE /favorites/3"]);
});

it.each([
  [refusals.favouritesFull, "full"],
  [refusals.gone, "gone"],
  [refusals.tooMany, "failed"],
  [refusals.down, "failed"],
  ["offline", "failed"],
] as const)("turns a refused heart back and gives the reason (%o)", async (refusal, outcome) => {
  const api = fakeShopApi();
  api.refuse("PUT /favorites", refusal);
  const { shop } = open();
  const saving = shop.favourites.toggle(12);
  expect(shop.favourites.has(12)).toBe(true);
  expect(await saving).toBe(outcome);
  expect(shop.favourites.has(12)).toBe(false);
  expect(shop.favourites.ids()).toEqual([]);
});

it("ends on her last choice when she taps a heart quickly", async () => {
  const api = fakeShopApi();
  const release = api.hold("PUT /favorites");
  const { shop } = open();
  const taps = [shop.favourites.toggle(6), shop.favourites.toggle(6), shop.favourites.toggle(6)];
  expect(shop.favourites.has(6)).toBe(true);
  await waitFor(() => expect(api.log()).toContain("PUT /favorites/6"));
  taps.push(shop.favourites.toggle(6));
  expect(shop.favourites.has(6)).toBe(false);
  release();
  expect(await Promise.all(taps)).toEqual(["done", "done", "done", "done"]);
  expect(shop.favourites.has(6)).toBe(false);
  expect(api.saved.favourites).toEqual([]);
  expect(api.log().slice(1)).toEqual(["PUT /favorites/6", "DELETE /favorites/6"]);
});

it("keeps a heart she turned while a read was on its way", async () => {
  const api = fakeShopApi({ favourites: [3] });
  const release = api.hold("GET /shopper");
  const { shop } = open();
  const saving = shop.favourites.toggle(12);
  release();
  await waitFor(() => expect(shop.favourites.has(3)).toBe(true));
  expect(shop.favourites.has(12)).toBe(true);
  await saving;
  expect(shop.favourites.ids()).toEqual([12, 3]);
});

it("waits for the server before the bag's count goes up", async () => {
  const api = fakeShopApi({ cart: { 8: 2 } });
  const { shop } = open();
  await waitFor(() => expect(shop.cart.count()).toBe(2));

  const release = api.hold("POST /cart/items");
  const adding = shop.cart.add(line(5, 3));
  await waitFor(() => expect(api.calls).toHaveLength(2));
  expect(shop.cart.count()).toBe(2);
  release();
  expect(await adding).toBe("added");
  expect(shop.cart.count()).toBe(5);
  expect(api.calls[1]).toEqual({
    method: "POST",
    path: "/cart/items",
    body: { variantId: 5, quantity: 3, atLeast: false },
  });
});

it("counts the whole bag from an add's answer when the first read failed", async () => {
  const api = fakeShopApi({ cart: { 8: 2 } });
  api.refuse("GET /shopper", "offline");
  const { shop } = open();
  expect(await shop.cart.add(line(5, 1))).toBe("added");
  expect(shop.cart.count()).toBe(3);
});

it.each([
  [refusals.outOfStock, "refused"],
  [refusals.lineFull, "lineFull"],
  [refusals.cartFull, "full"],
  [refusals.gone, "gone"],
  [{ status: 400, code: "VALIDATION_FAILED" }, "refused"],
  [refusals.busy, "failed"],
  [refusals.tooMany, "failed"],
  [refusals.down, "failed"],
  [{ status: 502, code: "UNEXPECTED_ERROR" }, "failed"],
  ["offline", "failed"],
] as const)("leaves the bag as it was when an add is refused (%o)", async (refusal, outcome) => {
  const api = fakeShopApi({ cart: { 5: 2 } });
  api.refuse("POST /cart/items", refusal);
  const { shop } = open();
  await waitFor(() => expect(shop.cart.count()).toBe(2));
  expect(await shop.cart.add(line(5, 1))).toBe(outcome);
  expect(shop.cart.count()).toBe(2);
});

it("sends one write at a time, so the first two never make two guests", async () => {
  const api = fakeShopApi();
  const release = api.hold("POST /cart/items");
  const { shop } = open();
  const first = shop.cart.add(line(5, 1));
  const second = shop.cart.add(line(6, 1));
  const heart = shop.favourites.toggle(9);
  await waitFor(() => expect(api.log()).toEqual(["GET /shopper", "POST /cart/items"]));
  release();
  expect(await Promise.all([first, second, heart])).toEqual(["added", "added", "done"]);
  expect(api.log().slice(1)).toEqual(["POST /cart/items", "POST /cart/items", "PUT /favorites/9"]);
  expect(shop.cart.count()).toBe(2);
});

it("sends nothing and says why when cookies are off", async () => {
  vi.spyOn(navigator, "cookieEnabled", "get").mockReturnValue(false);
  const api = fakeShopApi();
  const { shop } = open();
  expect(await shop.cart.add(line(5, 1))).toBe("noCookies");
  const heart = shop.favourites.toggle(12);
  expect(shop.favourites.has(12)).toBe(false);
  expect(await heart).toBe("noCookies");
  expect(shop.cart.count()).toBe(0);
  expect(api.calls).toEqual([]);
});

it("refuses nonsense without asking the server", async () => {
  const api = fakeShopApi();
  const shop = createServerShopStore();
  expect(await shop.cart.add(line(5, 0))).toBe("refused");
  expect(await shop.cart.add(line(-1, 1))).toBe("refused");
  expect(api.calls).toEqual([]);
});

it("takes over the lists of an older version of the shop instead of reading", async () => {
  localStorage.setItem("dk-shop", '{"version":1,"favourites":[3,4],"cart":{"8":2}}');
  const api = fakeShopApi({ favourites: [9] });
  const { shop } = open();
  await waitFor(() => expect(shop.cart.count()).toBe(2));
  expect(shop.favourites.ids()).toEqual([4, 3, 9]);
  expect(api.log()).toEqual(["POST /shopper/import"]);
  expect(localStorage.getItem("dk-shop")).toBeNull();
});

it("still reads what the server has when the old lists cannot be sent", async () => {
  localStorage.setItem("dk-shop", '{"version":1,"favourites":[3],"cart":{}}');
  const api = fakeShopApi({ cart: { 8: 1 } });
  api.refuse("POST /shopper/import", refusals.down);
  const { shop } = open();
  await waitFor(() => expect(shop.cart.count()).toBe(1));
  expect(localStorage.getItem("dk-shop")).not.toBeNull();

  window.dispatchEvent(new Event("focus"));
  await waitFor(() => expect(shop.favourites.has(3)).toBe(true));
  expect(localStorage.getItem("dk-shop")).toBeNull();
});

it("takes the header's count from the bag once it is read", async () => {
  // The list has what she asked for; the bag knows what can still be bought.
  const api = fakeShopApi({ cart: { 8: 3 } });
  const { shop } = open();
  await waitFor(() => expect(shop.cart.count()).toBe(3));
  api.answer("GET /cart", { lines: [fakeLine(8, 1)], itemsCount: 1, subtotal: 100 });
  const release = api.hold("GET /shopper");
  window.dispatchEvent(new Event("focus"));
  const reading = shop.cart.read("ar");
  release();
  expect((await reading).lines).toHaveLength(1);
  expect(shop.cart.count()).toBe(1);
  expect(api.log()).toEqual(["GET /shopper", "GET /shopper", "GET /cart"]);
});

it("does not let a plain read that was asked for earlier undo the bag's count", async () => {
  const api = fakeShopApi({ cart: { 8: 3 } });
  const { shop } = open();
  await waitFor(() => expect(shop.cart.count()).toBe(3));
  api.answer("GET /cart", { lines: [fakeLine(8, 1)], itemsCount: 1, subtotal: 100 });
  const reading = shop.cart.read("ar");
  window.dispatchEvent(new Event("focus"));
  await reading;
  await waitFor(() => expect(api.calls).toHaveLength(3));
  await new Promise((resolve) => setTimeout(resolve));
  expect(shop.cart.count()).toBe(1);
});

it("throws when the bag cannot be read, so the page can offer a retry", async () => {
  const api = fakeShopApi();
  api.refuse("GET /cart", refusals.down);
  await expect(createServerShopStore().cart.read("ar")).rejects.toMatchObject({ status: 503 });
});

it("joins quick taps on a stepper into one call and answers them all", async () => {
  const api = fakeShopApi({ cart: { 8: 1, 9: 1 } });
  const { shop } = open();
  await waitFor(() => expect(shop.cart.count()).toBe(2));
  const taps = [2, 3, 4].map((quantity) =>
    shop.cart.update({ variantId: 8, unitPrice: 100 }, quantity, "en"),
  );
  const other = shop.cart.update({ variantId: 9, unitPrice: 100 }, 2, "en");
  const changes = await Promise.all(taps);
  await other;
  expect(changes.map(({ problem }) => problem)).toEqual([undefined, undefined, undefined]);
  expect(api.calls.slice(1)).toEqual([
    { method: "PATCH", path: "/cart/items/8", body: { quantity: 4, unitPrice: 100 } },
    { method: "PATCH", path: "/cart/items/9", body: { quantity: 2, unitPrice: 100 } },
  ]);
  expect(shop.cart.count()).toBe(6);
});

it.each([
  [refusals.outOfStock, "refused"],
  [refusals.lineFull, "lineFull"],
  [refusals.lineGone, "gone"],
  [refusals.gone, "gone"],
  [refusals.down, "failed"],
  ["offline", "failed"],
] as const)("says why a line stayed as it was (%o)", async (refusal, problem) => {
  const api = fakeShopApi({ cart: { 8: 2 } });
  api.refuse("PATCH /cart/items/8", refusal);
  const { shop } = open();
  await waitFor(() => expect(shop.cart.count()).toBe(2));
  expect(await shop.cart.update({ variantId: 8, unitPrice: 100 }, 5, "en")).toEqual({ problem });
  expect(shop.cart.count()).toBe(2);
});

it("removes a line at once, and drops a new total that was still waiting", async () => {
  const api = fakeShopApi({ cart: { 8: 2, 9: 1 } });
  const { shop } = open();
  await waitFor(() => expect(shop.cart.count()).toBe(3));
  const step = shop.cart.update({ variantId: 8, unitPrice: 100 }, 3, "en");
  const removal = await shop.cart.remove(8, "en");
  expect(removal.problem).toBeUndefined();
  expect(await step).toEqual(removal);
  expect(shop.cart.count()).toBe(1);
  expect(api.log().slice(1)).toEqual(["DELETE /cart/items/8"]);
});

it("does not keep a new total waiting when she leaves the page", async () => {
  const api = fakeShopApi({ cart: { 8: 1 } });
  const { shop } = open();
  await waitFor(() => expect(shop.cart.count()).toBe(1));
  const step = shop.cart.update({ variantId: 8, unitPrice: 100 }, 3, "en");
  vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
  document.dispatchEvent(new Event("visibilitychange"));
  await waitFor(() => expect(api.log()).toContain("PATCH /cart/items/8"), { timeout: 200 });
  expect((await step).problem).toBeUndefined();
});

it("tells the server what she has seen before the bag is read again, and minds no failure", async () => {
  const api = fakeShopApi({ cart: { 8: 2 } });
  const shop = createServerShopStore();
  const lines = [{ variantId: 8, unitPrice: 100, quantity: 2 }];
  api.refuse("POST /cart/seen", "offline");
  shop.cart.seen(lines);
  shop.cart.seen(lines);
  expect((await shop.cart.read("en")).itemsCount).toBe(2);
  expect(api.log()).toEqual(["POST /cart/seen", "POST /cart/seen", "GET /cart"]);
  expect(api.calls[0]?.body).toEqual({ lines });
});

it("adds to her account's bag although her access token has ended", async () => {
  const api = fakeShopApi({ isCustomer: true, cart: { 8: 1 } });
  const { shop } = open();
  await waitFor(() => expect(shop.isCustomer()).toBe(true));

  api.refuse("POST /cart/items", refusals.sessionEnded);
  expect(await shop.cart.add(line(8, 2))).toBe("added");
  expect(shop.cart.count()).toBe(3);
  expect(api.log()).toEqual(["GET /shopper", "POST /cart/items", "POST /cart/items"]);
});

it("shows the guest's own lists once her sign-in is over", async () => {
  const api = fakeShopApi({ isCustomer: true, favourites: [12, 7], cart: { 8: 4 } });
  const { shop } = open();
  await waitFor(() => expect(shop.isCustomer()).toBe(true));

  api.refuse("PUT /favorites/3", refusals.sessionEnded);
  api.refuse("POST /auth/refresh", refusals.sessionEnded);
  api.answer("GET /shopper", { favorites: [3], cart: [], isCustomer: false });
  expect(await shop.favourites.toggle(3)).toBe("done");
  await waitFor(() => expect(shop.isCustomer()).toBe(false));
  expect(shop.favourites.ids()).toEqual([3]);
  expect(shop.cart.count()).toBe(0);
});

it("puts a code in the bag and takes it out again", async () => {
  const api = fakeShopApi({ cart: { 8: 3 } });
  const { shop } = open();
  const applied = await shop.cart.applyCoupon(" eid20", "ar");
  expect(applied).toMatchObject({ cart: { discount: 60, coupon: { code: "EID20" } } });
  expect(shop.cart.count()).toBe(3);
  expect(await shop.cart.removeCoupon("ar")).toMatchObject({ cart: { discount: 0, coupon: null } });
  // As she typed it: the server knows what a code looks like.
  expect(api.calls.slice(-2)).toEqual([
    { method: "POST", path: "/cart/coupon", body: { code: " eid20" } },
    { method: "DELETE", path: "/cart/coupon", body: undefined },
  ]);
});

it("says why a code was refused, and what is missing", async () => {
  const api = fakeShopApi({ cart: { 8: 1 } });
  const { shop } = open();
  expect(await shop.cart.applyCoupon("NOPE", "en")).toEqual({ problem: "COUPON_INVALID" });
  expect(await shop.cart.applyCoupon("EID20", "en")).toEqual({
    problem: "COUPON_MIN_SUBTOTAL",
    remaining: 200,
  });
  api.refuse("POST /cart/coupon", "offline");
  expect(await shop.cart.applyCoupon("EID20", "en")).toEqual({ problem: "NETWORK_ERROR" });
  api.refuse("DELETE /cart/coupon", "offline");
  expect(await shop.cart.removeCoupon("en")).toEqual({ problem: "failed" });
});

it("counts an add and a code once the server has taken them, and no refusal (016)", async () => {
  const api = fakeShopApi({ cart: { 8: 3 } });
  const { shop } = open();
  api.refuse("POST /cart/items", "offline");
  await shop.cart.add({ productId: 1, variantId: 8, quantity: 1 });
  await shop.cart.applyCoupon("NOPE", "ar");
  expect(countEvent).not.toHaveBeenCalled();

  expect(await shop.cart.add({ productId: 1, variantId: 8, quantity: 1 })).toBe("added");
  await shop.cart.applyCoupon("EID20", "ar");
  await shop.cart.removeCoupon("ar");
  expect(countEvent.mock.calls).toEqual([["add_to_bag"], ["coupon_applied"]]);
});
