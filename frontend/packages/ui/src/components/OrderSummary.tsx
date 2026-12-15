"use client";

import type { ReactNode } from "react";
import { cx } from "../cx";
import { type Locale, useLocale } from "../locale/LocaleProvider";
import { Button } from "./Button";

export interface OrderSummaryProps {
  /** Numbers are shown as money in the page's language, negative ones with a minus. */
  lines: { label: string; value: number | string; tone?: "discount" | "success" }[];
  /** As the server worked it out: it is shown, never calculated here. */
  total: number;
  title?: string;
  totalLabel?: string;
  /** The coupon field. */
  promo?: ReactNode;
  note?: string;
  ctaLabel?: string;
  onCheckout?: () => void;
  currency?: string;
  locale?: Locale;
  children?: ReactNode;
}

const tones = { discount: "text-accent-text", success: "text-success" };

export function OrderSummary({
  lines,
  total,
  title,
  totalLabel,
  promo,
  note,
  ctaLabel,
  onCheckout,
  currency,
  locale,
  children,
}: OrderSummaryProps) {
  const { t, money } = useLocale(locale);
  const show = (value: number | string) =>
    typeof value === "string" ? value : (value < 0 ? "−" : "") + money(Math.abs(value), currency);

  return (
    <section className="grid grid-cols-1 gap-4 rounded-lg bg-surface-sunken p-6">
      <h3 className="font-display text-heading-3 text-ink-heading">{title ?? t("orderSummary")}</h3>
      <dl className="grid gap-2">
        {lines.map(({ label, value, tone }) => (
          <div key={label} className="flex justify-between gap-4">
            <dt className="text-ink-muted">{label}</dt>
            <dd className={cx("font-medium tabular-nums", tone && tones[tone])}>{show(value)}</dd>
          </div>
        ))}
      </dl>
      {promo}
      <dl className="flex items-baseline justify-between border-t border-line-strong pt-4 font-semibold">
        <dt>{totalLabel ?? t("total")}</dt>
        <dd className="text-title-lg tabular-nums">{show(total)}</dd>
      </dl>
      {note && <p className="text-center text-body-sm text-ink-muted">{note}</p>}
      <Button size="lg" block onClick={onCheckout}>
        {ctaLabel ?? t("checkout")}
      </Button>
      {children}
    </section>
  );
}
