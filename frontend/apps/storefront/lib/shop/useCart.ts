import type { Locale } from "@dar-khadija/i18n";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { useBag } from "./ShopProvider";
import type { Cart, CartChange, CartLine, CartProblem } from "./shopStore";

/** Each opening reads the bag again, so an old price is never on the screen while the new one is on its way. */
let openings = 0;

/** The price and quantity notices end once she has seen them; the others stay until she removes the line. */
const endsWhenSeen = ({ warnings }: CartLine) =>
  warnings.includes("PRICE_CHANGED") || warnings.includes("QUANTITY_REDUCED");

/**
 * Her bag while the drawer or the bag page shows it (009, US1): read when it opens and whenever she comes
 * back to the page. A new quantity shows at once and goes back when the server refuses it.
 */
export function useCart(locale: Locale, open = true) {
  const bag = useBag();
  const queryClient = useQueryClient();
  const [queryKey] = useState(() => ["cart", locale, ++openings]);
  const query = useQuery({
    queryKey,
    queryFn: () => bag.read(locale),
    enabled: open,
    gcTime: 0,
    staleTime: 0,
    refetchOnWindowFocus: "always",
  });
  /** Quantities the server has not confirmed yet, as she left them. */
  const latest = useRef(new Map<number, number>());
  const [wanted, setWanted] = useState<ReadonlyMap<number, number>>(new Map());
  const [removing, setRemoving] = useState<ReadonlySet<number>>(new Set());
  const [problem, setProblem] = useState<CartProblem | null>(null);

  /** What is on the screen, so that a change she was not shown is still said next time. */
  const shown = useRef<Cart>(undefined);
  useEffect(() => {
    shown.current = query.data;
  }, [query.data]);
  useEffect(() => {
    if (!open) return;
    // The drawer closes or she goes to another page. Reading again or reloading the page ends no notice.
    return () => {
      const noticed = shown.current?.lines.filter(endsWhenSeen) ?? [];
      if (noticed.length === 0) return;
      bag.seen(
        noticed.map(({ variantId, unitPrice, quantity }) => ({ variantId, unitPrice, quantity })),
      );
    };
  }, [open, bag]);

  function settle(change: CartChange) {
    if (!change.problem) {
      queryClient.setQueryData<Cart>(queryKey, change.cart);
      return;
    }
    setProblem(change.problem);
    // The shop has moved on since the bag was read: show what it has now.
    if (change.problem !== "failed") void query.refetch();
  }

  async function changeQuantity(line: CartLine, quantity: number) {
    const { variantId } = line;
    latest.current.set(variantId, quantity);
    setWanted(new Map(latest.current));
    setProblem(null);
    const change = await bag.update(line, quantity, locale);
    // She tapped on meanwhile: only the answer to her last tap counts.
    if (latest.current.get(variantId) !== quantity) return;
    settle(change);
    latest.current.delete(variantId);
    setWanted(new Map(latest.current));
  }

  /** True once the line is gone. */
  async function remove({ variantId }: CartLine) {
    setProblem(null);
    setRemoving((lines) => new Set(lines).add(variantId));
    const change = await bag.remove(variantId, locale);
    settle(change);
    setRemoving((lines) => new Set([...lines].filter((id) => id !== variantId)));
    return !change.problem;
  }

  return {
    cart: query.data,
    /** The first read failed; a later one leaves what she sees. */
    failed: query.isError && !query.data,
    retry: () => void query.refetch(),
    quantityOf: (line: CartLine) => wanted.get(line.variantId) ?? line.quantity,
    isRemoving: (line: CartLine) => removing.has(line.variantId),
    /** The totals are of the bag before her last change. */
    settling: wanted.size > 0 || removing.size > 0,
    changeQuantity,
    remove,
    problem,
    dismissProblem: () => setProblem(null),
  };
}
