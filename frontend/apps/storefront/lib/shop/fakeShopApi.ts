import type { components } from "@dar-khadija/api-client";
import { vi } from "vitest";
import type { Cart, CartCoupon, CartLine } from "./shopStore";

type MyReview = components["schemas"]["MyReviewView"];

/** A line of the bag as the API sends it. */
export const fakeLine = (
  variantId: number,
  quantity: number,
  other: Partial<CartLine> = {},
): CartLine => ({
  variantId,
  productId: variantId,
  slug: `piece-${variantId}`,
  name: `Piece ${variantId}`,
  image: null,
  color: null,
  size: null,
  unitPrice: 100,
  previousUnitPrice: null,
  quantity,
  previousQuantity: null,
  maxQuantity: 10,
  lineTotal: 100 * quantity,
  available: true,
  warnings: [],
  ...other,
});

/** A code in the bag as the API sends it: 20% off, and she may use it. */
export const fakeCoupon = (other: Partial<CartCoupon> = {}): CartCoupon => ({
  code: "EID20",
  title: null,
  description: null,
  type: "Percentage",
  value: 20,
  status: "APPLIED",
  problem: null,
  remaining: null,
  checkedAtCheckout: false,
  ...other,
});

/** Her review of a product as the API sends it: four stars, and a comment that waits. */
export const fakeReview = (other: Partial<MyReview> = {}): MyReview => ({
  rating: 4,
  comment: "قماش جميل",
  status: "PENDING",
  name: "عميلة ٠٠٤٢",
  sentAt: "2026-12-20T10:00:00Z",
  isVerified: false,
  ...other,
});

/** One refusal of the shop's API, by its code; "offline" is a lost connection. */
export type Refusal =
  | {
      status: number;
      code: string;
      remaining?: number;
      retryAfterSeconds?: number;
      attemptsLeft?: number;
      /** What is wrong, by field. */
      errors?: Record<string, string[]>;
    }
  | "offline";

export const refusals = {
  outOfStock: { status: 409, code: "OUT_OF_STOCK" },
  lineFull: { status: 409, code: "CART_LIMIT_QUANTITY" },
  cartFull: { status: 409, code: "CART_LIMIT_LINES" },
  favouritesFull: { status: 409, code: "FAVORITES_LIMIT" },
  gone: { status: 404, code: "PRODUCT_NOT_FOUND" },
  busy: { status: 409, code: "CONCURRENCY_CONFLICT" },
  tooMany: { status: 429, code: "RATE_LIMITED" },
  lineGone: { status: 404, code: "CART_LINE_NOT_FOUND" },
  badCode: { status: 409, code: "COUPON_INVALID" },
  bagEmpty: { status: 409, code: "CART_EMPTY" },
  down: { status: 503, code: "SERVICE_UNAVAILABLE" },
  notProven: { status: 403, code: "PHONE_NOT_PROVEN" },
  backInStock: { status: 409, code: "VARIANT_IN_STOCK" },
  variantGone: { status: 404, code: "VARIANT_NOT_FOUND" },
  alertsFull: { status: 409, code: "ALERT_LIMIT" },
  /** Her access token has ended, or with POST /auth/refresh her whole sign-in. */
  sessionEnded: { status: 401, code: "SESSION_ENDED" },
} satisfies Record<string, Refusal>;

interface Call {
  method: string;
  path: string;
  body: unknown;
}

/**
 * For tests: one shopper's lists behind `fetch`, as the API keeps them. `refuse` makes the next calls whose
 * "METHOD /path" starts with the given text fail, `answer` gives them another answer, and `hold` keeps their answer back until it is released.
 * `other` answers what is not about her lists, such as a product's availability. Renewing her session works.
 * She has one review, of whatever product is asked for. `ratings` is how many the product has with hers.
 * Every message she sends from the contact page arrives.
 * She waits for the sizes in `alerts`. The code that proves a guest's number is 482913 (016).
 * It knows one discount code, EID20: 20% off a bag of 300 pounds or more.
 */
export function fakeShopApi({
  favourites = [],
  cart = {},
  coupon = null,
  isCustomer = false,
  review = null,
  name = null,
  ratings = 5,
  alerts = [],
  hasProvenPhone = isCustomer,
  other,
}: {
  favourites?: number[];
  cart?: Record<number, number>;
  coupon?: "EID20" | null;
  isCustomer?: boolean;
  review?: MyReview | null;
  /** How she signs; null for a guest without a number. */
  name?: string | null;
  ratings?: number;
  alerts?: number[];
  hasProvenPhone?: boolean;
  other?: (request: Request) => unknown;
} = {}) {
  const saved = {
    favourites: [...favourites],
    cart: new Map(entries(cart)),
    coupon,
    review,
    alerts: new Set(alerts),
    hasProvenPhone,
  };
  const calls: Call[] = [];
  const refused: { call: string; refusal: Refusal }[] = [];
  const answers: { call: string; body: unknown }[] = [];
  const held: { call: string; until: Promise<void> }[] = [];

  const count = () => [...saved.cart.values()].reduce((sum, quantity) => sum + quantity, 0);
  /** Every piece costs 100, and every product is there. */
  const bag = (): Cart => {
    const subtotal = count() * 100;
    const missing = 300 - subtotal;
    const discount = saved.coupon && missing <= 0 ? subtotal * 0.2 : 0;
    const waits = {
      status: "WAITING",
      problem: "COUPON_MIN_SUBTOTAL",
      remaining: missing,
    } as const;
    return {
      lines: [...saved.cart]
        .reverse()
        .map(([variantId, quantity]) => fakeLine(variantId, quantity)),
      itemsCount: count(),
      subtotal,
      discount,
      discountedSubtotal: subtotal - discount,
      coupon: saved.coupon && subtotal > 0 ? fakeCoupon(missing > 0 ? waits : {}) : null,
    };
  };
  const state = () => ({
    favorites: saved.favourites,
    cart: [...saved.cart].map(([variantId, quantity]) => ({ variantId, quantity })),
    isCustomer,
  });

  function take<T extends { call: string }>(list: T[], call: string) {
    const index = list.findIndex((item) => call.startsWith(item.call));
    return index < 0 ? undefined : list.splice(index, 1)[0];
  }

  const fetch = vi.fn(async (request: Request): Promise<Response> => {
    const { method } = request;
    const path = new URL(request.url).pathname.replace("/api/v1", "");
    const text = await request.clone().text();
    const call = `${method} ${path}`;
    const list =
      /^\/(shopper|cart|favorites|contact|back-in-stock|products\/\d+\/my-review)\b/.test(path);
    if (list) calls.push({ method, path, body: text ? JSON.parse(text) : undefined });

    const refuseWith = (refusal: Exclude<Refusal, "offline">) =>
      Response.json(
        { title: "Refused", traceId: "t", ...refusal },
        { status: refusal.status, headers: { "Content-Type": "application/problem+json" } },
      );

    await take(held, call)?.until;
    const refusal = take(refused, call)?.refusal;
    if (refusal === "offline") throw new TypeError("Failed to fetch");
    if (refusal) return refuseWith(refusal);

    const answer = take(answers, call);
    if (answer) return Response.json(answer.body);
    if (call === "POST /auth/refresh") return new Response(null, { status: 204 });
    if (!list) return Response.json(await other?.(request));
    if (call === "GET /shopper") return Response.json(state());
    if (call === "POST /contact") return new Response(null, { status: 204 });
    if (call === "POST /shopper/import") {
      const sent = JSON.parse(text) as ReturnType<typeof state>;
      saved.favourites = [...new Set([...[...sent.favorites].reverse(), ...saved.favourites])];
      for (const { variantId, quantity } of sent.cart)
        saved.cart.set(variantId, Math.max(quantity, saved.cart.get(variantId) ?? 0));
      return Response.json(state());
    }
    if (call === "POST /cart/items") {
      const { variantId, quantity, atLeast } = JSON.parse(text) as {
        variantId: number;
        quantity: number;
        atLeast: boolean;
      };
      const before = saved.cart.get(variantId) ?? 0;
      const line = atLeast ? Math.max(before, quantity) : before + quantity;
      saved.cart.set(variantId, line);
      return Response.json({ variantId, quantity: line, itemsCount: count() });
    }
    if (path.endsWith("/my-review")) {
      if (method === "GET") return Response.json({ review: saved.review, name });
      if (method === "DELETE") {
        saved.review = null;
        return new Response(null, { status: 204 });
      }
      const { rating, comment } = JSON.parse(text) as { rating: number; comment?: string | null };
      const before = saved.review;
      const status = comment ? "PENDING" : "COUNTED";
      const sent = fakeReview({
        rating,
        comment: comment || null,
        status: before && before.comment === comment ? before.status : status,
        name: name ?? "عميلة ٠٠٤٣",
      });
      saved.review = sent;
      return Response.json({ review: sent, rating: { average: 4, count: ratings } });
    }
    if (call === "GET /cart") return Response.json(bag());
    if (call === "POST /cart/seen") return new Response(null, { status: 204 });
    if (call === "DELETE /cart/coupon") {
      saved.coupon = null;
      return Response.json(bag());
    }
    if (call === "POST /cart/coupon") {
      const { code } = JSON.parse(text) as { code: string };
      if (code.trim().toUpperCase() !== "EID20") return refuseWith(refusals.badCode);
      const before = saved.coupon;
      saved.coupon = "EID20";
      const { coupon, ...rest } = bag();
      if (coupon?.status === "APPLIED") return Response.json({ ...rest, coupon });
      saved.coupon = before;
      return refuseWith({
        status: 409,
        code: "COUPON_MIN_SUBTOTAL",
        remaining: coupon?.remaining ?? 0,
      });
    }
    const id = Number(path.split("/").at(-1));
    if (path.startsWith("/back-in-stock")) {
      if (method === "GET")
        return Response.json({
          variantIds: [...saved.alerts],
          hasProvenPhone: saved.hasProvenPhone,
        });
      if (path.endsWith("/code"))
        return Response.json({ challengeId: "c", resendAfterSeconds: 60, expiresInSeconds: 300 });
      if (method === "DELETE") saved.alerts.delete(id);
      else {
        const { variantId, code } = JSON.parse(text) as { variantId: number; code?: string };
        if (code === "482913") saved.hasProvenPhone = true;
        else if (code) return refuseWith({ status: 400, code: "OTP_INVALID", attemptsLeft: 4 });
        if (!saved.hasProvenPhone) return refuseWith(refusals.notProven);
        saved.alerts.add(variantId);
      }
      return new Response(null, { status: 204 });
    }
    if (path.startsWith("/cart/items/")) {
      if (method === "DELETE") saved.cart.delete(id);
      else saved.cart.set(id, (JSON.parse(text) as { quantity: number }).quantity);
      return Response.json(bag());
    }
    saved.favourites = saved.favourites.filter((favourite) => favourite !== id);
    if (method === "PUT") saved.favourites.unshift(id);
    return new Response(null, { status: 204 });
  });
  vi.stubGlobal("fetch", fetch);

  return {
    saved,
    calls,
    /** The calls about her lists, as "METHOD /path". */
    log: () => calls.map(({ method, path }) => `${method} ${path}`),
    refuse: (call: string, refusal: Refusal) => void refused.push({ call, refusal }),
    /** What the next such call answers instead. */
    answer: (call: string, body: unknown) => void answers.push({ call, body }),
    hold(call: string) {
      let release = () => {};
      held.push({ call, until: new Promise((resolve) => (release = resolve)) });
      return () => release();
    },
  };
}

const entries = (cart: Record<number, number>) =>
  Object.entries(cart).map(([id, quantity]) => [Number(id), quantity] as const);
