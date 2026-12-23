import type { Locale } from "@dar-khadija/i18n";
import { useLocale } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import type { CartLine } from "@/lib/shop/shopStore";

/** A line's colour and size, and what changed since she last saw it, in words. */
export function useLineText(locale: Locale) {
  const t = useTranslations("storefront.cart");
  const { money, num } = useLocale(locale);

  return (line: CartLine) => ({
    variant:
      [line.color, line.size].filter(Boolean).join(locale === "ar" ? "، " : ", ") || undefined,
    note: line.warnings.map((warning) => {
      switch (warning) {
        case "PRICE_CHANGED":
          return t("priceChanged", {
            from: money(line.previousUnitPrice ?? line.unitPrice),
            to: money(line.unitPrice),
          });
        case "QUANTITY_REDUCED":
          return t("quantityReduced", {
            from: num(line.previousQuantity ?? line.quantity),
            to: num(line.quantity),
          });
        case "OUT_OF_STOCK":
          return t("soldOut");
        case "UNAVAILABLE":
          return t("unavailable");
      }
    }),
  });
}
