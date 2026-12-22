import type { Locale } from "@dar-khadija/i18n";
import {
  FreeShippingProgress,
  OrderSummary,
  type OrderSummaryProps,
  useLocale,
} from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import type { Cart } from "@/lib/shop/shopStore";

/** The server's subtotal and shipping estimate, shared by the drawer and the bag page. */
export function CartTotals({
  cart: { subtotal, shipping, freeShipping },
  busy,
  locale,
  children,
}: {
  cart: Pick<Cart, "subtotal" | "shipping" | "freeShipping">;
  busy: boolean;
  locale: Locale;
  children?: ReactNode;
}) {
  const t = useTranslations("storefront.cart");
  const { money } = useLocale(locale);
  const lines: OrderSummaryProps["lines"] = [{ label: t("subtotal"), value: subtotal }];

  if (shipping) {
    const { from, isFree } = shipping;
    const value = isFree
      ? t("shippingFree")
      : from == null
        ? t("shippingAtCheckout")
        : t("shippingFrom", { amount: money(from) });
    lines.push({ label: t("shipping"), value, tone: isFree ? "success" : undefined });
  }

  return (
    <OrderSummary title={t("summary")} lines={lines} busy={busy} locale={locale}>
      {freeShipping && (
        <FreeShippingProgress
          threshold={freeShipping.threshold}
          remaining={freeShipping.remaining}
          label={t("shippingProgress")}
          message={
            freeShipping.remaining === 0
              ? t("shippingReached")
              : t("shippingRemaining", { amount: money(freeShipping.remaining) })
          }
        />
      )}
      {children}
    </OrderSummary>
  );
}
