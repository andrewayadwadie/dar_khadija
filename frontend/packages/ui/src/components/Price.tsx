"use client";

import { cx } from "../cx";
import { type Locale, useLocale } from "../locale/LocaleProvider";
import { Badge } from "./Badge";

export interface PriceProps {
  amount: number;
  /** The old price. Ignored when it is not higher. */
  compareAt?: number;
  size?: "sm" | "md" | "lg";
  showDiscount?: boolean;
  currency?: string;
  locale?: Locale;
  className?: string;
}

const sizes = { sm: "text-label font-semibold", md: "text-price", lg: "text-price-lg" };

export function Price({
  amount,
  compareAt = 0,
  size = "md",
  showDiscount = true,
  currency,
  locale,
  className,
}: PriceProps) {
  const { t, num, money } = useLocale(locale);
  const onSale = compareAt > amount;
  const discount = num(1 - amount / compareAt, { style: "percent", maximumFractionDigits: 0 });

  return (
    <span className={cx("inline-flex flex-wrap items-baseline gap-2 tabular-nums", className)}>
      <bdi className={cx(sizes[size], onSale ? "text-accent-text" : "text-ink")}>
        {money(amount, currency)}
      </bdi>
      {onSale && (
        <s className="text-price-compare text-ink-muted">
          <span className="sr-only">{t("was")} </span>
          <bdi>{money(compareAt, currency)}</bdi>
        </s>
      )}
      {onSale && showDiscount && (
        <Badge tone="sale" className="self-center">
          {/* "−25%" in English, the word "خصم" and a space in Arabic. */}
          {t("off") + (t("off").length > 1 ? " " : "") + discount}
        </Badge>
      )}
    </span>
  );
}
