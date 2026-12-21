"use client";

import { formatNumber, type Locale } from "@dar-khadija/i18n";
import { Badge } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";

export interface StockBadgeProps {
  locale: Locale;
  inStock: boolean;
  lowStockCount?: number | null;
}

export function StockBadge({ locale, inStock, lowStockCount }: StockBadgeProps) {
  const t = useTranslations("storefront.product.stock");
  if (!inStock) return <Badge tone="danger">{t("soldOut")}</Badge>;
  if (lowStockCount == null) return <Badge tone="success">{t("inStock")}</Badge>;

  return (
    <Badge tone="warning">
      {t("lowStock", { count: lowStockCount, shown: formatNumber(lowStockCount, locale) })}
    </Badge>
  );
}
