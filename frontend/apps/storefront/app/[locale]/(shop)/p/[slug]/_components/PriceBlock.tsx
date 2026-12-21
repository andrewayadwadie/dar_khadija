"use client";

import type { Locale } from "@dar-khadija/i18n";
import { Price } from "@dar-khadija/ui";
import { sellable } from "@/lib/variants";
import { useProductSelection } from "./selection";
import { StockBadge } from "./StockBadge";

export function PriceBlock({
  locale,
  amount,
  compareAt,
}: {
  locale: Locale;
  amount: number;
  compareAt?: number;
}) {
  const { rows, variant } = useProductSelection();
  const inStock = variant ? sellable(variant) : rows.some(sellable);

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
      <Price amount={amount} compareAt={compareAt} size="lg" locale={locale} />
      <span role="status">
        <StockBadge
          locale={locale}
          inStock={inStock}
          lowStockCount={variant?.stock === "low" ? variant.lowStockCount : undefined}
        />
      </span>
    </div>
  );
}
