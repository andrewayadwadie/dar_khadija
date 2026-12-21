import type { Locale } from "@dar-khadija/i18n";
import { ChipLink } from "@dar-khadija/ui";
import { getTranslations } from "next-intl/server";

/**
 * "All" for the category on the page and a chip for each of its active children, in the dashboard's order
 * (006 FR-002). On phones the row scrolls sideways inside itself, so the page never does.
 */
export async function SubcategoryChips({
  locale,
  category,
  items,
}: {
  locale: Locale;
  category: { slug: string; name: string };
  /** The active children, in order. */
  items: { id: number; slug: string; name: string }[];
}) {
  if (!items.length) return null;
  const t = await getTranslations({ locale, namespace: "storefront.listing" });
  const href = (slug: string) => `/${locale}/c/${slug}`;

  return (
    <nav aria-label={t("subcategories", { name: category.name })} className="w-full min-w-0">
      {/* The padding keeps the focus ring inside the scrolling row. */}
      <ul className="relative -m-1 flex snap-x gap-2 overflow-x-auto overscroll-x-contain p-1 [scrollbar-width:none] md:flex-wrap md:overflow-visible">
        <li className="shrink-0 snap-start">
          <ChipLink href={href(category.slug)} current prefetch={false}>
            {t("all")}
          </ChipLink>
        </li>
        {items.map((child) => (
          <li key={child.id} className="shrink-0 snap-start">
            <ChipLink href={href(child.slug)} prefetch={false}>
              {child.name}
            </ChipLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}
