import { BidiText } from "@dar-khadija/i18n";
import type { OrderSummaryProps } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";

/** The line "Discount (EID20)" of every summary that a shopper sees. Without a discount there is none. */
export function useDiscountLine() {
  const t = useTranslations("storefront.cart.coupon");
  return (
    code: string | null | undefined,
    discount: number,
    { appear = false } = {},
  ): OrderSummaryProps["lines"] =>
    code && discount > 0
      ? [
          {
            key: "discount",
            label: <BidiText>{t("discount", { code })}</BidiText>,
            value: -discount,
            tone: "discount",
            appear,
          },
        ]
      : [];
}
