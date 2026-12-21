/** One add to the bag: `quantity` more pieces of a product's variant. */
export interface AddToBag {
  productId: number;
  variantId: number;
  quantity: number;
}

/**
 * What became of an add. Only "added" changes the bag.
 * - refused: the server will not fill the line's new total (sold out, or above the line limit)
 * - gone: the product is no longer shown to shoppers
 * - failed: the check could not be made (network), so nothing was saved
 */
export type AddOutcome = "added" | "refused" | "gone" | "failed";

/** The server's verdict on a bag line's total after the add (POST …/variants/validate-add). */
export type LineVerdict = "approved" | "refused" | "gone";

/** Asks the server about a line's proposed total. Throws when it cannot be reached. */
export type ValidateLine = (
  productId: number,
  variantId: number,
  lineQuantity: number,
) => Promise<LineVerdict>;

/** The storefront's cart and favourites port. The browser adapter is replaced in feature 009. */
export interface ShopStore {
  favourites: {
    ids(): readonly number[];
    has(productId: number): boolean;
    toggle(productId: number): void;
  };
  cart: {
    /** Saves the line only after the server approves its new total. Main Add, sticky Add and quick add share it. */
    add(request: AddToBag): Promise<AddOutcome>;
    count(): number;
    /** The pieces of one variant already in the bag. */
    quantityOf(variantId: number): number;
  };
  subscribe(listener: () => void): () => void;
}
