import { formatNumber, type Locale } from "@dar-khadija/i18n";
import { Rating } from "@dar-khadija/ui";
import { getTranslations } from "next-intl/server";
import type { ProductDetailView } from "@/lib/api";

export async function RatingSummary({
  locale,
  rating,
}: {
  locale: Locale;
  rating: ProductDetailView["rating"];
}) {
  const { average, count } = rating;
  if (count < 3) return null;

  const t = await getTranslations({ locale, namespace: "storefront.product.rating" });
  return (
    <div className="flex flex-wrap items-center gap-2 text-body-sm text-ink-muted">
      <Rating value={average} locale={locale} />
      <span>{t("count", { count, shown: formatNumber(count, locale) })}</span>
    </div>
  );
}
