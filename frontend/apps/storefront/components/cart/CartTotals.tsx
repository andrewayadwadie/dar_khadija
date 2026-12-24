import type { Locale } from "@dar-khadija/i18n";
import { OrderSummary, type OrderSummaryProps, useLocale } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import type { Cart } from "@/lib/shop/shopStore";
import { paysShipping } from "../coupon/paysShipping";
import { useDiscountLine } from "../coupon/useDiscountLine";
import { FreeShipping } from "./FreeShipping";

/** The server's subtotal, discount and shipping estimate, shared by the drawer and the bag page. */
export function CartTotals({
  cart: { subtotal, discount, discountedSubtotal, coupon, shipping, freeShipping },
  promo,
  busy,
  locale,
  children,
}: {
  cart: Pick<
    Cart,
    "subtotal" | "discount" | "discountedSubtotal" | "coupon" | "shipping" | "freeShipping"
  >;
  /** The field for a discount code. */
  promo?: ReactNode;
  busy: boolean;
  locale: Locale;
  children?: ReactNode;
}) {
  const t = useTranslations("storefront.cart");
  const discountLine = useDiscountLine();
  const { money } = useLocale(locale);
  const lines: OrderSummaryProps["lines"] = [
    { label: t("subtotal"), value: subtotal },
    ...discountLine(coupon?.code, discount, { appear: true }),
  ];
  const freeByCode = paysShipping(coupon);

  if (coupon && discount > 0)
    lines.push({ label: t("coupon.afterDiscount"), value: discountedSubtotal, appear: true });

  if (shipping) {
    const { from, isFree } = shipping;
    const value = isFree
      ? t(freeByCode ? "coupon.freeShipping" : "shippingFree")
      : from == null
        ? t("shippingAtCheckout")
        : t("shippingFrom", { amount: money(from) });
    lines.push({ label: t("shipping"), value, tone: isFree ? "success" : undefined });
  }

  return (
    <OrderSummary title={t("summary")} lines={lines} promo={promo} busy={busy} locale={locale}>
      {!freeByCode && <FreeShipping progress={freeShipping} locale={locale} />}
      {children}
    </OrderSummary>
  );
}
