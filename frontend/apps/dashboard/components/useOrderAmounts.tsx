import { BidiText } from "@dar-khadija/i18n";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";

interface Amounts {
  subtotal: number;
  discount: number;
  shippingFee: number;
  total: number;
  coupon?: { code: string; type: string } | null;
}

/** An order's amounts line by line, on its page and on the invoice. The coupon's code stands where it took something off. */
export function useOrderAmounts({ subtotal, discount, shippingFee, total, coupon }: Amounts) {
  const t = useTranslations("dashboard.orders");
  const withCode = (text: "discountWithCode" | "shippingWithCode", code: string) => (
    <BidiText>{t(text, { code })}</BidiText>
  );
  const lines: { key: string; label: ReactNode; value: number; tone?: "discount" }[] = [
    { key: "subtotal", label: t("subtotal"), value: subtotal },
  ];
  if (coupon && discount > 0)
    lines.push({
      key: "discount",
      label: withCode("discountWithCode", coupon.code),
      value: -discount,
      tone: "discount",
    });
  lines.push(
    {
      key: "shipping",
      label:
        coupon?.type === "FreeShipping" ? withCode("shippingWithCode", coupon.code) : t("shipping"),
      value: shippingFee,
    },
    { key: "total", label: t("total"), value: total },
  );
  return lines;
}
