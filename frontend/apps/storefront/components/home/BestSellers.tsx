import { getTranslations } from "next-intl/server";
import type { SectionProps } from "./section-props";
import { ProductRow } from "./ProductRow";

/** The flagged products in the dashboard's order, from every category. */
export async function BestSellers({ section, first, locale }: SectionProps) {
  const t = await getTranslations({ locale, namespace: "storefront" });
  return (
    <ProductRow
      first={first}
      locale={locale}
      title={section.title || t("bestSellers.title")}
      href={`/${locale}/best-sellers`}
      seeAll={t("home.seeAll")}
      products={section.products ?? []}
    />
  );
}
