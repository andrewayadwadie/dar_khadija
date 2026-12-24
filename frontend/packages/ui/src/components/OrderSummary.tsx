"use client";

import { type ReactNode, useId } from "react";
import { cx } from "../cx";
import { type Locale, useLocale } from "../locale/LocaleProvider";
import { Button } from "./Button";

type SummaryLine = {
  value: number | string;
  tone?: "discount" | "success";
  /** The line fades in when it joins the others. Its number never moves. */
  appear?: boolean;
} & (
  | { label: string; key?: string }
  /** Such as a label with a code, which stands in a `<bdi dir="ltr">`. */
  | { label: ReactNode; key: string }
);

export interface OrderSummaryProps {
  /** Numbers are shown as money in the page's language, negative ones with a minus. */
  lines: SummaryLine[];
  /** As the server worked it out: it is shown, never calculated here. Without it there is only a subtotal. */
  total?: number;
  title?: string;
  totalLabel?: string;
  /** The coupon field. */
  promo?: ReactNode;
  note?: string;
  ctaLabel?: string;
  /** Without it there is no button. */
  onCheckout?: () => void;
  /** The numbers are being worked out again. */
  busy?: boolean;
  currency?: string;
  locale?: Locale;
  children?: ReactNode;
}

const number = "tabular-nums transition-opacity duration-fast group-aria-busy/summary:opacity-60";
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
  busy = false,
  currency,
  locale,
  children,
}: OrderSummaryProps) {
  const { t, money } = useLocale(locale);
  const id = useId();
  const show = (value: number | string) =>
    typeof value === "string" ? value : (value < 0 ? "−" : "") + money(Math.abs(value), currency);

  return (
    <section
      aria-labelledby={id}
      aria-busy={busy}
      className="group/summary grid grid-cols-1 gap-4 rounded-lg bg-surface-sunken p-6"
    >
      <h3 id={id} className="font-display text-heading-3 text-ink-heading">
        {title ?? t("orderSummary")}
      </h3>
      <dl className="grid gap-2">
        {lines.map(({ label, key = label as string, value, tone, appear }) => (
          <div
            key={key}
            className={cx(
              "flex justify-between gap-4",
              appear &&
                "transition-[opacity,translate] duration-base ease-out starting:opacity-0 motion-safe:starting:translate-y-2",
            )}
          >
            <dt className="text-ink-muted">{label}</dt>
            <dd className={cx(number, "font-medium", tone && tones[tone])}>{show(value)}</dd>
          </div>
        ))}
      </dl>
      {promo}
      {total !== undefined && (
        <dl className="flex items-baseline justify-between border-t border-line-strong pt-4 font-semibold">
          <dt>{totalLabel ?? t("total")}</dt>
          <dd className={cx(number, "text-title-lg")}>{show(total)}</dd>
        </dl>
      )}
      {note && <p className="text-center text-body-sm text-ink-muted">{note}</p>}
      {onCheckout && (
        <Button size="lg" block onClick={onCheckout}>
          {ctaLabel ?? t("checkout")}
        </Button>
      )}
      {children}
    </section>
  );
}
