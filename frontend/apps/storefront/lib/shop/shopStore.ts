import type { components } from "@dar-khadija/api-client";
import type { Locale } from "@dar-khadija/i18n";

/** Her bag at current prices and stock, as the server last worked it out. */
export type Cart = components["schemas"]["CartView"];
export type CartLine = Cart["lines"][number];
export type FavoritesPage = components["schemas"]["PagedListOfProductCardView"];

/** One add to the bag: `quantity` more pieces of a product's variant. */
export interface AddToBag {
  productId: number;
  variantId: number;
  quantity: number;
}

/**
 * What became of an add. Only "added" changes the bag.
 * - refused: the line's new total cannot be filled (sold out, or more than there is)
 * - lineFull: the line would hold more than ten pieces
 * - full: the bag has no room for another line
 * - gone: the product is no longer shown to shoppers
 * - noCookies: the browser blocks cookies, so nothing can be kept and nothing was sent
 * - failed: the shop could not save it (network, too many requests), so nothing changed
 */
export type AddOutcome =
  "added" | "refused" | "lineFull" | "full" | "gone" | "noCookies" | "failed";

/** Why a line in the bag stayed as it was; the words mean the same as for an add. */
export type CartProblem = "refused" | "lineFull" | "gone" | "failed";

/** The bag after a change, or why there was none. */
export type CartChange = { cart: Cart; problem?: undefined } | { problem: CartProblem };

/** Why a heart turned back. */
export type FavouriteProblem = "full" | "gone" | "noCookies" | "failed";

export type FavouriteOutcome = "done" | FavouriteProblem;

/** The storefront's cart and favourites port. The server owns both lists; this is what the page shows of them. */
export interface ShopStore {
  favourites: {
    /** Newest first. */
    ids(): readonly number[];
    has(productId: number): boolean;
    /** The heart turns at once, and back again when the server does not save it. */
    toggle(productId: number): Promise<FavouriteOutcome>;
    /** Remove a card from the favourites page, including when the header state has not loaded. */
    remove(productId: number): Promise<FavouriteOutcome>;
    read(locale: Locale, page: number, signal: AbortSignal): Promise<FavoritesPage>;
  };
  cart: {
    /** The server adds the pieces or refuses. Main Add, sticky Add and quick add share it. */
    add(request: AddToBag): Promise<AddOutcome>;
    /** The pieces of every line in the bag. */
    count(): number;
    /** The whole bag, for the drawer and the bag page. Throws when it cannot be read. */
    read(locale: Locale): Promise<Cart>;
    /** Sets a line's total. Quick calls for one line become one, and all get its answer. */
    update(variantId: number, quantity: number, locale: Locale): Promise<CartChange>;
    remove(variantId: number, locale: Locale): Promise<CartChange>;
  };
  /** The lists are read while something listens. */
  subscribe(listener: () => void): () => void;
}
