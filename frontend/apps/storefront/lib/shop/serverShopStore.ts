import { type Api, ApiError, type components, createApi } from "@dar-khadija/api-client";
import { sendWithRenewal } from "@/lib/auth/renewSession";
import { handOver } from "./handOver";
import type {
  AddOutcome,
  Cart,
  CartChange,
  CartProblem,
  CouponRefusal,
  FavouriteProblem,
  ShopStore,
} from "./shopStore";

type ShopperState = components["schemas"]["ShopperState"];

/** The API's refusals by code. Anything else (a 429, a 503, a proxy page, no network) is "failed". */
const addRefusals: Partial<Record<string, AddOutcome>> = {
  OUT_OF_STOCK: "refused",
  VALIDATION_FAILED: "refused",
  CART_LIMIT_QUANTITY: "lineFull",
  CART_LIMIT_LINES: "full",
  PRODUCT_NOT_FOUND: "gone",
};
const lineRefusals: Partial<Record<string, CartProblem>> = {
  OUT_OF_STOCK: "refused",
  VALIDATION_FAILED: "refused",
  CART_LIMIT_QUANTITY: "lineFull",
  CART_LINE_NOT_FOUND: "gone",
  PRODUCT_NOT_FOUND: "gone",
};
const favouriteRefusals: Partial<Record<string, FavouriteProblem>> = {
  FAVORITES_LIMIT: "full",
  PRODUCT_NOT_FOUND: "gone",
};

function reason<T>(error: unknown, refusals: Partial<Record<string, T>>) {
  return (error instanceof ApiError && refusals[error.code]) || "failed";
}
const lineProblem = (error: unknown): CartChange => ({ problem: reason(error, lineRefusals) });
/** The API's own code: only the code field, which most pages never load, knows the words for it. */
const couponProblem = (error: unknown): CouponRefusal =>
  error instanceof ApiError
    ? { problem: error.code, remaining: error.remaining }
    : { problem: "failed" };

/** Taps on a stepper this close together become one call. */
const STEP_MS = 300;

/** A line's new total that has not been sent yet. */
interface Step {
  timer: number;
  send: () => void;
  /** Answers it with the change that took its place. */
  join: (change: Promise<CartChange>) => void;
}

const positive = (value: number) => Number.isSafeInteger(value) && value > 0;

/**
 * Her favourites and bag, kept by the server for the guest cookie (009) or for her account (010). The page asks for them once, and
 * again whenever she comes back to it, so another tab's changes arrive.
 */
export function createServerShopStore(
  browser: Window | undefined = typeof window === "undefined" ? undefined : window,
): ShopStore {
  const listeners = new Set<() => void>();
  let client: Api | undefined;
  /** What the server last said, newest first. */
  let saved: readonly number[] = [];
  let count = 0;
  /** She is signed in, so the lists are her account's. */
  let isCustomer = false;
  /** Hearts the server has not confirmed yet, and how she left them. */
  const wanted = new Map<number, boolean>();
  let favourites = saved;

  function changed() {
    const added = [...wanted.keys()].filter((id) => wanted.get(id) && !saved.includes(id));
    favourites = [...added.reverse(), ...saved.filter((id) => wanted.get(id) !== false)];
    for (const listener of listeners) listener();
  }

  /**
   * One call at a time. A read therefore never brings back what a write has just changed, and the first two
   * writes of a new visitor cannot make two guests, of which the browser would keep only the last.
   */
  let queue: Promise<unknown> = Promise.resolve();
  function inTurn<T>(work: (api: Api) => Promise<T>): Promise<T> {
    const run = queue.then(() =>
      work((client ??= createApi(window.location.origin, sendWithRenewal(becameGuest)))),
    );
    queue = run.catch(() => undefined);
    return run;
  }

  /** How often the bag itself was read or changed. Its count is right where the plain lists only have what she asked for. */
  let bags = 0;
  function show(cart: Cart) {
    bags++;
    count = cart.itemsCount;
    changed();
  }

  /** Her sign-in ended: what is shown was her account's, and the guest she is now has lists of her own. */
  function becameGuest() {
    void refresh();
  }

  let initialRead: Promise<void> | undefined;
  let reading = false;
  async function refresh() {
    if (!browser?.navigator.cookieEnabled || reading) return;
    reading = true;
    const before = bags;
    try {
      const state = await inTurn(
        async (api): Promise<ShopperState | undefined> =>
          (await handOver(api, browser)) ??
          (await api.GET("/api/v1/shopper", { cache: "no-store" })).data,
      );
      if (!state) return;
      isCustomer = state.isCustomer;
      saved = state.favorites;
      if (bags === before) count = state.cart.reduce((sum, line) => sum + line.quantity, 0);
      changed();
    } catch {
      // The counts stay as they are until she comes back to the page.
    } finally {
      reading = false;
    }
  }

  const steps = new Map<number, Step>();

  /** Sends a change of the bag and shows the bag that comes back. */
  async function changeBag<Refused>(
    send: (api: Api) => Promise<{ data?: Cart }>,
    refused: (error: unknown) => Refused,
  ) {
    try {
      const { data } = await inTurn(send);
      if (!data) return refused(undefined);
      show(data);
      return { cart: data };
    } catch (error) {
      return refused(error);
    }
  }

  const cameBack = () => {
    if (browser?.document.visibilityState === "visible") void refresh();
    // She may be leaving for good: what she chose last does not wait any longer.
    else for (const step of [...steps.values()]) step.send();
  };

  async function saveHeart(api: Api, id: number, remove: boolean) {
    const save = wanted.get(id);
    if (save === undefined) return "done"; // An earlier turn already saved her last choice.
    let problem: FavouriteProblem | undefined;
    if (save !== saved.includes(id) || (remove && !save)) {
      // It is sent even if she leaves the page right after the tap.
      const request = { params: { path: { productId: id } }, keepalive: true };
      try {
        if (save) await api.PUT("/api/v1/favorites/{productId}", request);
        else await api.DELETE("/api/v1/favorites/{productId}", request);
        const others = saved.filter((other) => other !== id);
        saved = save ? [id, ...others] : others;
      } catch (error) {
        problem = reason(error, favouriteRefusals);
      }
    }
    // She tapped again meanwhile: that choice has its own turn, and its own answer.
    if (wanted.get(id) !== save) return "done";
    wanted.delete(id);
    changed();
    return problem ?? "done";
  }

  async function setHeart(id: number, save: boolean, remove = false) {
    if (!browser || !positive(id)) return "failed";
    if (!browser.navigator.cookieEnabled) return "noCookies";
    wanted.set(id, save);
    changed();
    return inTurn((api) => saveHeart(api, id, remove));
  }

  return {
    favourites: {
      ids: () => favourites,
      has: (id) => favourites.includes(id),
      toggle: (id) => setHeart(id, !favourites.includes(id)),
      remove: (id) => setHeart(id, false, true),
      async read(locale, page, signal) {
        // The migration must finish before the first page tries to read the saved cards.
        await (initialRead ??= refresh());
        const query = { lang: locale, page };
        const { data } = await inTurn((api) =>
          api.GET("/api/v1/favorites", { params: { query }, cache: "no-store", signal }),
        );
        if (!data) throw new Error("The favourites came without their content");
        return data;
      },
    },
    cart: {
      count: () => count,
      async add({ variantId, quantity, atLeast = false }) {
        if (!positive(variantId) || !positive(quantity)) return "refused";
        if (!browser) return "failed";
        if (!browser.navigator.cookieEnabled) return "noCookies";
        try {
          const body = { variantId, quantity, atLeast };
          const { data } = await inTurn((api) => api.POST("/api/v1/cart/items", { body }));
          if (!data) return "failed";
          count = data.itemsCount;
          changed();
          return "added";
        } catch (error) {
          return reason(error, addRefusals);
        }
      },
      async read(locale) {
        const query = { lang: locale };
        const { data } = await inTurn((api) =>
          api.GET("/api/v1/cart", { params: { query }, cache: "no-store" }),
        );
        if (!data) throw new Error("The bag came without its content");
        show(data);
        return data;
      },
      async update({ variantId, unitPrice }, quantity, locale) {
        if (!browser) return { problem: "failed" };
        const waiting = steps.get(variantId);
        browser.clearTimeout(waiting?.timer);
        let join: Step["join"] = () => {};
        const answer = new Promise<CartChange>((resolve) => (join = resolve));
        const send = () => {
          browser.clearTimeout(step.timer);
          steps.delete(variantId);
          const params = { path: { variantId }, query: { lang: locale } };
          const request = { params, body: { quantity, unitPrice }, keepalive: true };
          join(
            changeBag((api) => api.PATCH("/api/v1/cart/items/{variantId}", request), lineProblem),
          );
        };
        const step: Step = { timer: browser.setTimeout(send, STEP_MS), send, join };
        steps.set(variantId, step);
        waiting?.join(answer);
        return answer;
      },
      async remove(variantId, locale) {
        const params = { path: { variantId }, query: { lang: locale } };
        const removing = changeBag(
          (api) => api.DELETE("/api/v1/cart/items/{variantId}", { params, keepalive: true }),
          lineProblem,
        );
        // A new total for a line that goes away is not sent any more.
        const waiting = steps.get(variantId);
        browser?.clearTimeout(waiting?.timer);
        steps.delete(variantId);
        waiting?.join(removing);
        return removing;
      },
      applyCoupon(code, lang) {
        const request = { params: { query: { lang } }, body: { code } };
        return changeBag((api) => api.POST("/api/v1/cart/coupon", request), couponProblem);
      },
      removeCoupon(lang) {
        const request = { params: { query: { lang } }, keepalive: true };
        return changeBag((api) => api.DELETE("/api/v1/cart/coupon", request), lineProblem);
      },
      seen(lines) {
        // In turn, so a bag that is opened right after is read without the notices.
        inTurn((api) => api.POST("/api/v1/cart/seen", { body: { lines }, keepalive: true })).catch(
          () => undefined,
        );
      },
    },
    isCustomer: () => isCustomer,
    subscribe(listener) {
      if (listeners.size === 0) {
        browser?.addEventListener("focus", cameBack);
        browser?.document.addEventListener("visibilitychange", cameBack);
        const read = refresh();
        initialRead ??= read;
      }
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
        if (listeners.size > 0) return;
        browser?.removeEventListener("focus", cameBack);
        browser?.document.removeEventListener("visibilitychange", cameBack);
      };
    },
  };
}
