/** The storefront's cart and favourites port. The browser adapter is replaced in feature 009. */
export interface ShopStore {
  favourites: {
    ids(): readonly number[];
    has(productId: number): boolean;
    toggle(productId: number): void;
  };
  cart: {
    add(variantId: number, quantity: number): void | Promise<void>;
    count(): number;
  };
  subscribe(listener: () => void): () => void;
}
