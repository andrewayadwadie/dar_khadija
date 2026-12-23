import type { Locale } from "@dar-khadija/i18n";
import { FreeShippingProgress, useLocale } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import type { Cart } from "@/lib/shop/shopStore";

/** How far her bag is from free shipping. Nothing when the shop offers none. */
export function FreeShipping({
  progress,
  locale,
}: {
  progress: Cart["freeShipping"];
  locale: Locale;
}) {
  const t = useTranslations("storefront.cart");
  const { money } = useLocale(locale);
  if (!progress) return null;

  const { threshold, remaining } = progress;
  return (
    <FreeShippingProgress
      threshold={threshold}
      remaining={remaining}
      label={t("shippingProgress")}
      message={
        remaining === 0
          ? t("shippingReached")
          : t("shippingRemaining", { amount: money(remaining) })
      }
    />
  );
}
