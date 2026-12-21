import { ChipLink } from "@dar-khadija/ui";
import { getLocale, getTranslations } from "next-intl/server";
import { NotFoundContent } from "@/components/NotFoundContent";
import { getCategories } from "@/lib/api";

/** An unknown or hidden category: the main categories, so the shopper can go on from here. */
export default async function CategoryNotFound() {
  const locale = await getLocale();
  const [t, categories] = await Promise.all([
    getTranslations({ locale, namespace: "storefront.categoryNotFound" }),
    getCategories(locale),
  ]);

  return (
    <NotFoundContent locale={locale} title={t("title")} lead={t("lead")}>
      {categories.length > 0 && (
        <nav aria-label={t("categories")} className="mt-4">
          <ul className="flex flex-wrap justify-center gap-2">
            {categories.map((category) => (
              <li key={category.id}>
                <ChipLink href={`/${locale}/c/${category.slug}`} prefetch={false}>
                  {category.name}
                </ChipLink>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </NotFoundContent>
  );
}
