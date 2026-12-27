"use client";

import { Badge, type BadgeProps, useLocale } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import type { StockReason } from "./StockAdjustDialog";

const reasonTones: Record<StockReason, BadgeProps["tone"]> = {
  Restock: "success",
  Return: "success",
  Damage: "danger",
  Correction: "neutral",
  Order: "brand",
  OrderCancel: "warning",
};

export function ReasonBadge({ reason }: { reason: StockReason }) {
  const t = useTranslations("dashboard.catalog.stock.reasons");
  return <Badge tone={reasonTones[reason]}>{t(reason)}</Badge>;
}

/** Out of stock, low (under the shop's threshold) or the number of pieces. */
export function StockBadge({
  quantity,
  threshold,
  low,
}: { quantity: number } & ({ threshold: number; low?: never } | { low: true; threshold?: never })) {
  const t = useTranslations("dashboard.catalog.products");
  const { num } = useLocale();
  if (quantity === 0) return <Badge tone="danger">{t("out")}</Badge>;
  if (low || quantity < threshold)
    return <Badge tone="warning">{t("left", { count: num(quantity) })}</Badge>;
  return (
    <span className="whitespace-nowrap text-ink-muted">
      {t("pieces", { count: quantity, shown: num(quantity) })}
    </span>
  );
}

/** "Black · M" in her language; a variant with neither is the whole product. */
export function useVariantName() {
  const t = useTranslations("dashboard.catalog.variants");
  const { lang } = useLocale();
  return ({
    colorNameAr,
    colorNameEn,
    sizeCode,
  }: {
    colorNameAr?: string | null;
    colorNameEn?: string | null;
    sizeCode?: string | null;
  }) => {
    const color = lang === "ar" ? (colorNameAr ?? colorNameEn) : (colorNameEn ?? colorNameAr);
    const parts = [color, sizeCode].filter(Boolean);
    return parts.length ? parts.join(" · ") : t("everything");
  };
}
