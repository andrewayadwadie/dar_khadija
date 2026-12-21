"use client";

import { useQueryStates } from "nuqs";
import { createContext, type ReactNode, use, useState } from "react";
import {
  paramsFromSelection,
  productParamOptions,
  productParsers,
  selectionFromParams,
} from "@/lib/product-params";
import {
  defaultSelection,
  lineLimit,
  MAX_PER_LINE,
  type Selection,
  type VariantRow,
  variantFor,
} from "@/lib/variants";

export interface ProductOptions {
  productId: number;
  colors: readonly { id: number; name: string; hex: string }[];
  sizes: readonly { id: number; code: string }[];
}

/** What the picker asks for when Add is pressed before the choice is complete. */
export type Missing = "color" | "size";
type RefreshAvailability = () => Promise<readonly VariantRow[] | undefined>;

export interface ProductChoice extends ProductOptions {
  /** The display map: the first read's rows, or the refreshed ones (US2). Never the authority for an add. */
  rows: readonly VariantRow[];
  refreshAvailability?: RefreshAvailability;
  selection: Selection;
  select(next: Selection): void;
  /** The complete choice, even when it is sold out; undefined while a colour or size is missing. */
  variant: VariantRow | undefined;
  quantity: number;
  setQuantity(quantity: number): void;
  /** Where the stepper stops for the current choice: the low-stock count when low, else 10. */
  maxQuantity: number;
  /** Set by Add when the choice is incomplete; `ask` grows each time so the picker moves focus again. */
  missing: { option: Missing; ask: number } | null;
  askFor(option: Missing): void;
}

const Choice = createContext<ProductChoice | null>(null);

/**
 * The product page's choice of colour, size and quantity, shared by the pickers, the price and stock line,
 * Add to bag and the gallery. Colour and size live in the address (`?color=&size=`), the quantity in state.
 * An only colour or an only size counts as chosen.
 */
export function ProductSelectionProvider({
  rows,
  refreshAvailability,
  children,
  productId,
  colors,
  sizes,
}: ProductOptions & {
  rows: readonly VariantRow[];
  refreshAvailability?: RefreshAvailability;
  children: ReactNode;
}) {
  const [params, setParams] = useQueryStates(productParsers, productParamOptions);
  const [chosenQuantity, setQuantity] = useState(1);
  const [missing, setMissing] = useState<ProductChoice["missing"]>(null);

  const fallback = defaultSelection(
    colors.map((color) => color.id),
    sizes.map((size) => size.id),
  );
  const fromAddress = selectionFromParams(params, { colors, sizes });
  const selection = {
    colorId: fromAddress.colorId ?? fallback.colorId,
    sizeId: fromAddress.sizeId ?? fallback.sizeId,
  };
  const variant = variantFor(rows, selection, { colors: colors.length, sizes: sizes.length });
  const maxQuantity = variant ? Math.max(1, lineLimit(variant)) : MAX_PER_LINE;

  const value: ProductChoice = {
    productId,
    colors,
    sizes,
    rows,
    refreshAvailability,
    selection,
    select: (next) => {
      setMissing(null);
      void setParams(paramsFromSelection(next, { colors, sizes }));
    },
    variant,
    quantity: Math.min(chosenQuantity, maxQuantity),
    setQuantity,
    maxQuantity,
    missing,
    askFor: (option) => setMissing((last) => ({ option, ask: (last?.ask ?? 0) + 1 })),
  };

  return <Choice value={value}>{children}</Choice>;
}

export function useProductSelection() {
  const choice = use(Choice);
  if (!choice) throw new Error("ProductSelectionProvider is missing");
  return choice;
}
