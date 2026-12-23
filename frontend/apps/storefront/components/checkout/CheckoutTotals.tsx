import type { Locale } from "@dar-khadija/i18n";
import { OrderSummary, type OrderSummaryProps, useLocale } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import type { Quote } from "@/lib/checkout/seenQuote";
import { FreeShipping } from "../cart/FreeShipping";

/** What the order comes to, as the server worked it out. */
export function CheckoutTotals({
  quote: { subtotal, shipping, total, freeShipping },
  before,
  busy,
  locale,
  children,
}: {
  quote: Quote;
  /** What she had agreed to, when a refusal showed that it is no longer right. */
  before?: Quote;
  busy: boolean;
  locale: Locale;
  children: ReactNode;
}) {
  const t = useTranslations("storefront.checkout.totals");
  const bag = useTranslations("storefront.cart");
  const { money } = useLocale(locale);
  const lines: OrderSummaryProps["lines"] = [
    { label: bag("subtotal"), value: subtotal },
    {
      label: bag("shipping"),
      value: !shipping ? t("afterAddress") : shipping.isFree ? bag("shippingFree") : shipping.fee,
      tone: shipping?.isFree ? "success" : undefined,
    },
  ];
  const changes = [
    ["shippingChanged", before?.shipping?.fee, shipping?.fee],
    ["totalChanged", before?.total, total],
  ] as const;

  return (
    <OrderSummary
      title={t("title")}
      lines={lines}
      total={total ?? undefined}
      busy={busy}
      locale={locale}
    >
      <FreeShipping progress={freeShipping} locale={locale} />
      {changes.map(
        ([text, from, to]) =>
          from != null &&
          to != null &&
          from !== to && (
            <p key={text} className="text-body-sm text-warning">
              {t(text, { from: money(from), to: money(to) })}
            </p>
          ),
      )}
      {children}
    </OrderSummary>
  );
}
