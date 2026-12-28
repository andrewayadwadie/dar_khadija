import { randomUUID } from "node:crypto";
import { type Browser, type BrowserContext, expect } from "@playwright/test";
import type { components } from "../../packages/api-client/src/schema";
import { api, makeCategory, makeProduct, read } from "./catalog";
import { makeCoupon } from "./coupons";
import { storefront } from "./customer";
import { dashboardUrl, signIn } from "./dashboard";
import { deliverToTwo } from "./shipping";

type CategoryView = components["schemas"]["CategoryView"];
type ProductView = components["schemas"]["ProductView"];

/** A piece that can be ordered. */
export interface Piece {
  id: number;
  variantId: number;
  name: string;
  path: string;
}

/**
 * A shop that delivers to Cairo and Giza for 50 EGP and sells the given pieces, 20 of each, as the Owner. `close` puts
 * the settings back; an ordered piece cannot be deleted, so the pieces are archived and their category is hidden.
 */
export async function openShop(browser: Browser, prices: Record<string, number>) {
  const delivery = await deliverToTwo(browser);
  const context = await browser.newContext({ baseURL: dashboardUrl });
  const owner = await context.newPage();
  await signIn(owner);
  const run = Date.now().toString(36);
  const categoryId = await makeCategory(owner, "رف الطلبات", `Order shelf ${run}`, false);
  const pieces: Piece[] = [];
  for (const [name, price] of Object.entries(prices)) {
    const id = await makeProduct(
      owner,
      categoryId,
      { ar: name, en: `Order piece ${pieces.length} ${run}` },
      { stock: 20, picture: true, publish: true, price },
    );
    const { slug, variants } = await read<ProductView>(owner, `/products/${id}`);
    const [variant] = variants;
    if (!variant) throw new Error("The product has no variant");
    pieces.push({ id, variantId: variant.id, name, path: `/ar/p/${slug}` });
  }

  const pieceOf = (name: string) => {
    const piece = pieces.find((one) => one.name === name);
    if (!piece) throw new Error(`No piece ${name}`);
    return piece;
  };
  return {
    piece: pieceOf,
    /** Another price, or a higher one that it had before, which puts it on sale. Or a video. */
    async change(
      name: string,
      changes: Partial<Pick<ProductView, "price" | "compareAtPrice" | "videoUrl">>,
    ) {
      const product = await read<ProductView>(owner, `/products/${pieceOf(name).id}`);
      const saved = await api(owner, "PUT", `/products/${product.id}`, { ...product, ...changes });
      expect(saved.ok(), await saved.text()).toBe(true);
    },
    makeCoupon: (changes?: Parameters<typeof makeCoupon>[1]) => makeCoupon(owner, changes),
    async stock(name: string) {
      const { variants } = await read<ProductView>(owner, `/products/${pieceOf(name).id}`);
      return variants[0]?.stockQuantity;
    },
    /** Takes an order from where it is all the way to her door. */
    async deliver(number: string) {
      const found = await api(owner, "POST", "/orders/search", { q: number });
      const { items } = (await found.json()) as components["schemas"]["PagedListOfAdminOrderRow"];
      const path = `/orders/${items[0]?.id}`;
      const steps = ["Pending", "Confirmed", "Preparing", "Shipped", "Delivered"];
      for (const status of steps.slice(steps.indexOf(items[0]?.status ?? "Pending") + 1)) {
        const { version } = await read<components["schemas"]["AdminOrderView"]>(owner, path);
        const moved = await api(owner, "PATCH", `${path}/status`, { status, version });
        expect(moved.ok(), await moved.text()).toBe(true);
      }
    },
    /** Decides on every comment about a piece, as the inbox does. */
    async decide(name: string, status: components["schemas"]["ReviewStatus"]) {
      const { items } = await read<components["schemas"]["PagedListOfAdminReviewView"]>(
        owner,
        `/reviews?productId=${pieceOf(name).id}`,
      );
      const decided = await api(owner, "POST", "/reviews/status", {
        reviews: items.map(({ id, version }) => ({ id, version })),
        status,
      } satisfies components["schemas"]["SetReviewStatus"]);
      expect(decided.ok(), await decided.text()).toBe(true);
    },
    async close() {
      for (const { id } of pieces) await api(owner, "POST", `/products/${id}/archive`);
      // Or it would take a place in the header of every later test.
      const shelf = await read<CategoryView>(owner, `/categories/${categoryId}`);
      const hidden = await api(owner, "PUT", `/categories/${categoryId}`, {
        ...shelf,
        isActive: false,
      });
      expect(hidden.ok(), await hidden.text()).toBe(true);
      await context.close();
      await delivery.restore();
    },
  };
}

/** Puts pieces in this browser's bag without the screens. */
export async function fillBag(context: BrowserContext, wanted: [Piece, quantity: number][]) {
  for (const [{ variantId }, quantity] of wanted) {
    const added = await context.request.post(`${storefront}/api/v1/cart/items`, {
      data: { variantId, quantity },
    });
    expect(added.ok(), await added.text()).toBe(true);
  }
}

/** Saves an address in her account. The first one is her default. */
export async function saveAddress(context: BrowserContext, label: string, governorate = "القاهرة") {
  const served = (await (
    await context.request.get(`${storefront}/api/v1/governorates?lang=ar`)
  ).json()) as components["schemas"]["PublicGovernorate"][];
  const governorateId = served.find(({ name }) => name === governorate)?.id;
  const saved = await context.request.post(`${storefront}/api/v1/me/addresses?lang=ar`, {
    data: { governorateId, city: "مدينة نصر", street: "شارع الطيران", building: "12", label },
  });
  expect(saved.ok(), await saved.text()).toBe(true);
}

/** Orders what is in this browser's bag to her default address, without the screens. Gives the order's number back. */
export async function orderBag(context: BrowserContext, locale: "ar" | "en" = "ar") {
  const { request } = context;
  const addresses = (await (
    await request.get(`${storefront}/api/v1/me/addresses`)
  ).json()) as components["schemas"]["AddressView"][];
  const address = addresses.find(({ isDefault }) => isDefault);
  if (!address) throw new Error("She has no address");
  const { lines, discount, coupon, shipping, total } = (await (
    await request.get(`${storefront}/api/v1/checkout?governorateId=${address.governorateId}`)
  ).json()) as components["schemas"]["CheckoutView"];
  const placed = await request.post(`${storefront}/api/v1/checkout/place-order?lang=${locale}`, {
    data: {
      addressId: address.id,
      seen: {
        lines: lines.map(({ variantId, quantity, unitPrice }) => ({
          variantId,
          quantity,
          unitPrice,
        })),
        discount,
        couponCode: coupon?.status === "APPLIED" ? coupon.code : null,
        shippingFee: shipping?.fee ?? 0,
        total: total ?? 0,
      } satisfies components["schemas"]["SeenQuote"],
      idempotencyKey: randomUUID(),
    },
  });
  expect(placed.status(), await placed.text()).toBe(201);
  return ((await placed.json()) as components["schemas"]["PlacedOrder"]).orderNumber;
}

/** Her order as the shop shows it to her. */
export async function orderOf(context: BrowserContext, number: string) {
  const answer = await context.request.get(`${storefront}/api/v1/me/orders/${number}?lang=ar`);
  expect(answer.ok(), await answer.text()).toBe(true);
  return (await answer.json()) as components["schemas"]["MyOrderView"];
}
