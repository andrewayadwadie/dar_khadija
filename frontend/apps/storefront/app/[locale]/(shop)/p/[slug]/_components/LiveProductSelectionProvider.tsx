"use client";

import type { Locale } from "@dar-khadija/i18n";
import type { ReactNode } from "react";
import type { VariantRow } from "@/lib/variants";
import { type ProductOptions, ProductSelectionProvider } from "./selection";
import { useLiveAvailability } from "./useLiveAvailability";

export function LiveProductSelectionProvider({
  productId,
  locale,
  colors,
  sizes,
  rows,
  children,
}: ProductOptions & { locale: Locale; rows: readonly VariantRow[]; children: ReactNode }) {
  const availability = useLiveAvailability(productId, locale, rows);

  return (
    <ProductSelectionProvider
      productId={productId}
      colors={availability.options?.colors ?? colors}
      sizes={availability.options?.sizes ?? sizes}
      rows={availability.variants}
      refreshAvailability={availability.refreshAvailability}
    >
      {children}
    </ProductSelectionProvider>
  );
}
