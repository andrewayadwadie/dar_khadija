import { BidiText } from "@dar-khadija/i18n";
import type { OrderSummaryProps } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import type { Order } from "@/lib/orders/useOrders";
import { useDiscountLine } from "../coupon/useDiscountLine";

/** What a placed order came to before its total, on the confirmation and on its own page. */
export function useOrderLines({
  subtotal,
  discount,
  couponCode,
  freeShippingByCoupon,
  shippingFee,
}: Order): OrderSummaryProps["lines"] {
  const t = useTranslations("storefront.cart");
  const discountLine = useDiscountLine();
  return [
    { label: t("subtotal"), value: subtotal },
    ...discountLine(couponCode, discount),
    {
      key: "shipping",
      // A code that paid the delivery took nothing off the pieces, so this is where it is named.
      label:
        freeShippingByCoupon && couponCode ? (
          <BidiText>{t("coupon.shipping", { code: couponCode })}</BidiText>
        ) : (
          t("shipping")
        ),
      value: shippingFee === 0 ? t("shippingFree") : shippingFee,
      tone: shippingFee === 0 ? "success" : undefined,
    },
  ];
}
