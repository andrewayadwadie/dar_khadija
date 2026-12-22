import type { Locale } from "@dar-khadija/i18n";
import { ChipLink } from "@dar-khadija/ui";
import { getTranslations } from "next-intl/server";
import { getCategories } from "@/lib/api";

const SHOWN = 3;

/** Where to go when a search found nothing: the first main categories, as in the overlay (008 US1). */
export async function CategoryLinks({ locale }: { locale: Locale }) {
  const [t, categories] = await Promise.all([
    getTranslations({ locale, namespace: "storefront.search" }),
    getCategories(locale),
  ]);
  if (!categories.length) return null;
  return (
    <nav aria-label={t("browse")} className="flex flex-wrap justify-center gap-2">
      {categories.slice(0, SHOWN).map((category) => (
        <ChipLink key={category.id} href={`/${locale}/c/${category.slug}`} prefetch={false}>
          {category.name}
        </ChipLink>
      ))}
    </nav>
  );
}
