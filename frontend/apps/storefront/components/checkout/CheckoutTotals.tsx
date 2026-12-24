import type { Locale } from "@dar-khadija/i18n";
import { OrderSummary, type OrderSummaryProps, useLocale } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import type { Quote } from "@/lib/checkout/seenQuote";
import { FreeShipping } from "../cart/FreeShipping";
import { paysShipping } from "../coupon/paysShipping";
import { useDiscountLine } from "../coupon/useDiscountLine";

/** What the order comes to, as the server worked it out. */
export function CheckoutTotals({
  quote: { subtotal, discount, coupon, shipping, total, freeShipping },
  before,
  promo,
  busy,
  locale,
  children,
}: {
  quote: Quote;
  /** What she had agreed to, when a refusal showed that it is no longer right. */
  before?: Quote;
  /** The field for a discount code. */
  promo: ReactNode;
  busy: boolean;
  locale: Locale;
  children: ReactNode;
}) {
  const t = useTranslations("storefront.checkout.totals");
  const bag = useTranslations("storefront.cart");
  const discountLine = useDiscountLine();
  const { money } = useLocale(locale);
  const freeByCode = paysShipping(coupon);

  let delivery: OrderSummaryProps["lines"][number]["value"] = t("afterAddress");
  if (freeByCode) delivery = bag("coupon.freeShipping");
  else if (shipping) delivery = shipping.isFree ? bag("shippingFree") : shipping.fee;
  const lines: OrderSummaryProps["lines"] = [
    { label: bag("subtotal"), value: subtotal },
    ...discountLine(coupon?.code, discount, { appear: true }),
    {
      label: bag("shipping"),
      value: delivery,
      tone: freeByCode || shipping?.isFree ? "success" : undefined,
    },
  ];
  const changes = [
    ["discountChanged", before?.discount, discount],
    ["shippingChanged", before?.shipping?.fee, shipping?.fee],
    ["totalChanged", before?.total, total],
  ] as const;

  return (
    <OrderSummary
      title={t("title")}
      lines={lines}
      total={total ?? undefined}
      promo={promo}
      busy={busy}
      locale={locale}
    >
      {!freeByCode && <FreeShipping progress={freeShipping} locale={locale} />}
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
