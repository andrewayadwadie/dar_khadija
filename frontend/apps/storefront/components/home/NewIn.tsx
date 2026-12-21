import { getTranslations } from "next-intl/server";
import { ProductRow } from "./ProductRow";
import type { SectionProps } from "./section-props";

export async function NewIn({ section, first, locale }: SectionProps) {
  const t = await getTranslations({ locale, namespace: "storefront" });
  return (
    <ProductRow
      first={first}
      locale={locale}
      title={section.title || t("nav.new")}
      href={`/${locale}/new`}
      seeAll={t("home.seeAll")}
      products={section.products ?? []}
    />
  );
}
