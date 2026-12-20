import { getTranslations } from "next-intl/server";
import { HomeSection, HomeText } from "./HomeSection";
import type { SectionProps } from "./section-props";
import { ProductRow } from "./ProductRow";

export async function CategoryRows({ section, first, locale }: SectionProps) {
  const t = await getTranslations({ locale, namespace: "storefront.home" });
  return (
    <>
      {(section.title || section.subtitle) && (
        <HomeSection first={first} title={section.title} className="grid gap-2">
          <HomeText first={first}>{section.subtitle}</HomeText>
        </HomeSection>
      )}
      {section.rows?.map(({ category, products }, index) => (
        <ProductRow
          key={category.id}
          first={first && index === 0}
          locale={locale}
          title={category.name}
          href={`/${locale}/c/${category.slug}`}
          seeAll={t("seeAll")}
          products={products}
        />
      ))}
    </>
  );
}
