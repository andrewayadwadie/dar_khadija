import { vi } from "vitest";
import type { CartLine } from "./shopStore";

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

/** One refusal of the shop's API, by its code; "offline" is a lost connection. */
export type Refusal = { status: number; code: string } | "offline";

export const refusals = {
  outOfStock: { status: 409, code: "OUT_OF_STOCK" },
  lineFull: { status: 409, code: "CART_LIMIT_QUANTITY" },
  cartFull: { status: 409, code: "CART_LIMIT_LINES" },
  favouritesFull: { status: 409, code: "FAVORITES_LIMIT" },
  gone: { status: 404, code: "PRODUCT_NOT_FOUND" },
  busy: { status: 409, code: "CONCURRENCY_CONFLICT" },
  tooMany: { status: 429, code: "RATE_LIMITED" },
  lineGone: { status: 404, code: "CART_LINE_NOT_FOUND" },
  down: { status: 503, code: "SERVICE_UNAVAILABLE" },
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
 */
export function fakeShopApi({
  favourites = [],
  cart = {},
  isCustomer = false,
  other,
}: {
  favourites?: number[];
  cart?: Record<number, number>;
  isCustomer?: boolean;
  other?: (request: Request) => unknown;
} = {}) {
  const saved = { favourites: [...favourites], cart: new Map(entries(cart)) };
  const calls: Call[] = [];
  const refused: { call: string; refusal: Refusal }[] = [];
  const answers: { call: string; body: unknown }[] = [];
  const held: { call: string; until: Promise<void> }[] = [];

  const count = () => [...saved.cart.values()].reduce((sum, quantity) => sum + quantity, 0);
  /** Every piece costs 100, and every product is there. */
  const bag = () => ({
    lines: [...saved.cart].reverse().map(([variantId, quantity]) => fakeLine(variantId, quantity)),
    itemsCount: count(),
    subtotal: count() * 100,
  });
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
    const list = /^\/(shopper|cart|favorites)\b/.test(path);
    if (list) calls.push({ method, path, body: text ? JSON.parse(text) : undefined });

    await take(held, call)?.until;
    const refusal = take(refused, call)?.refusal;
    if (refusal === "offline") throw new TypeError("Failed to fetch");
    if (refusal)
      return Response.json(
        { title: "Refused", traceId: "t", ...refusal },
        { status: refusal.status, headers: { "Content-Type": "application/problem+json" } },
      );

    const answer = take(answers, call);
    if (answer) return Response.json(answer.body);
    if (call === "POST /auth/refresh") return new Response(null, { status: 204 });
    if (!list) return Response.json(await other?.(request));
    if (call === "GET /shopper") return Response.json(state());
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
    if (call === "GET /cart") return Response.json(bag());
    if (call === "POST /cart/seen") return new Response(null, { status: 204 });
    const id = Number(path.split("/").at(-1));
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
