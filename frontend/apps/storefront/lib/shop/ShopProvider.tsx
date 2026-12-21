"use client";

import { createContext, type ReactNode, useContext, useState, useSyncExternalStore } from "react";
import { createLocalShopStore } from "./localShopStore";
import type { ShopStore } from "./shopStore";
import { validateLine } from "./validateLine";

const Shop = createContext<ShopStore | null>(null);
const zero = () => 0;
const unselected = () => false;

export function ShopProvider({ children }: { children: ReactNode }) {
  const [store] = useState(() => createLocalShopStore({ validate: validateLine }));
  return <Shop value={store}>{children}</Shop>;
}

function useShop() {
  const store = useContext(Shop);
  if (!store) throw new Error("ShopProvider is missing");
  return store;
}

export function useFavourite(productId: number) {
  const { favourites, subscribe } = useShop();
  const active = useSyncExternalStore(subscribe, () => favourites.has(productId), unselected);
  return { active, toggle: () => favourites.toggle(productId) };
}

export function useFavouriteCount() {
  const { favourites, subscribe } = useShop();
  return useSyncExternalStore(subscribe, () => favourites.ids().length, zero);
}

export function useCartCount() {
  const { cart, subscribe } = useShop();
  return useSyncExternalStore(subscribe, cart.count, zero);
}

/** The validated add: it resolves to "added" only after the server approved the line's new total. */
export function useAddToCart() {
  return useShop().cart.add;
}

/** The pieces of one variant already in the bag, kept current across tabs. */
export function useBagQuantity(variantId: number | undefined) {
  const { cart, subscribe } = useShop();
  return useSyncExternalStore(
    subscribe,
    () => (variantId === undefined ? 0 : cart.quantityOf(variantId)),
    zero,
  );
}
