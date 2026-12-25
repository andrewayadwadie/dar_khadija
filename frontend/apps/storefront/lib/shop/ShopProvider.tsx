"use client";

import { Toast } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import { createContext, type ReactNode, useContext, useState, useSyncExternalStore } from "react";
import { createServerShopStore } from "./serverShopStore";
import type { FavouriteProblem, ShopStore } from "./shopStore";

interface ShopContext {
  store: ShopStore;
  explain: (problem: FavouriteProblem) => void;
}

const Shop = createContext<ShopContext | null>(null);
const zero = () => 0;
const unselected = () => false;

const heartMessages = {
  full: "favouritesFull",
  gone: "favouriteGone",
  noCookies: "noCookies",
  failed: "favouriteFailed",
} as const satisfies Record<FavouriteProblem, string>;

/** Her favourites and bag for every part of the page, and the one message that says why a heart turned back. */
export function ShopProvider({ children }: { children: ReactNode }) {
  const t = useTranslations("storefront.quickAdd");
  const [store] = useState(() => createServerShopStore());
  const [problem, setProblem] = useState<FavouriteProblem | null>(null);
  return (
    <Shop value={{ store, explain: setProblem }}>
      {children}
      <Toast tone="danger" open={problem !== null} onClose={() => setProblem(null)}>
        {problem && t(heartMessages[problem])}
      </Toast>
    </Shop>
  );
}

function useShop() {
  const shop = useContext(Shop);
  if (!shop) throw new Error("ShopProvider is missing");
  return shop;
}

export function useFavourite(productId: number) {
  const { store, explain } = useShop();
  const { favourites, subscribe } = store;
  const active = useSyncExternalStore(subscribe, () => favourites.has(productId), unselected);
  async function toggle() {
    const outcome = await favourites.toggle(productId);
    if (outcome !== "done") explain(outcome);
  }
  return { active, toggle };
}

export function useSavedProducts() {
  const { store, explain } = useShop();
  return {
    read: store.favourites.read,
    async remove(productId: number) {
      const outcome = await store.favourites.remove(productId);
      if (outcome !== "done") explain(outcome);
      return outcome === "done";
    },
  };
}

export function useFavouriteCount() {
  const { favourites, subscribe } = useShop().store;
  return useSyncExternalStore(subscribe, () => favourites.ids().length, zero);
}

export function useCartCount() {
  const { cart, subscribe } = useShop().store;
  return useSyncExternalStore(subscribe, cart.count, zero);
}

/** Resolves to "added" only after the server put the pieces in the bag. */
export function useAddToCart() {
  return useShop().store.cart.add;
}

/** The bag itself: reading and changing its lines. Pages use `useCart`. */
export function useBag() {
  return useShop().store.cart;
}

/** Makes a call of her own in the queue of her lists. */
export function useInTurn() {
  return useShop().store.inTurn;
}

/** False until the server has said that she is signed in. */
export function useIsCustomer() {
  const { subscribe, isCustomer } = useShop().store;
  return useSyncExternalStore(subscribe, isCustomer, unselected);
}
