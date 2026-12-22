import { formatMoney, formatNumber, type Locale } from "@dar-khadija/i18n";
import { getTranslations } from "next-intl/server";
import { getFacets } from "@/lib/api";
import { type ListQuery, VALUE_FILTERS } from "@/lib/listing";
import { countFilters, type ListingChoices } from "@/lib/listing-params";
import { type AppliedFilter, AppliedChips } from "./AppliedChips";
import { FilterMessages } from "./FilterMessages";

/** Starts reading the names of the chips while the page reads its products. */
export function preloadApplied(locale: Locale, choices: ListingChoices, query: ListQuery) {
  if (countFilters(choices, "drawer") > 0) void getFacets(locale, query);
}

/**
 * The chips of the filters in the address, drawn on the server so they do not push the page down later.
 * Their names come from the filters' own counts, which are only read when there is a chip to name. A value
 * the shop no longer has keeps its short name from the address: she can still take it off.
 */
export async function AppliedFilters({
  locale,
  choices,
  query,
}: {
  locale: Locale;
  choices: ListingChoices;
  /** The list on the page, as asked from the API. */
  query: ListQuery;
}) {
  // Without a chip the row is empty, but it is there to make room when she chooses one.
  const [t, facets] = await Promise.all([
    getTranslations({ locale, namespace: "storefront.filters" }),
    countFilters(choices, "drawer") > 0 ? getFacets(locale, query) : null,
  ]);
  const money = (amount: number) => formatMoney(amount, locale);
  const { minPrice, maxPrice, minRating, bestSeller } = choices;

  const items: AppliedFilter[] = [];
  if (minPrice !== null && maxPrice !== null) {
    items.push({
      filter: "price",
      label: t("priceBetween", { from: money(minPrice), to: money(maxPrice) }),
    });
  } else if (minPrice !== null) {
    items.push({ filter: "price", label: t("priceFrom", { from: money(minPrice) }) });
  } else if (maxPrice !== null) {
    items.push({ filter: "price", label: t("priceTo", { to: money(maxPrice) }) });
  }
  for (const filter of VALUE_FILTERS) {
    for (const value of choices[filter]) {
      const label =
        filter === "sizes"
          ? value
          : (facets?.[filter].find((option) => option.slug === value)?.name ?? value);
      items.push({ filter, value, label });
    }
  }
  if (minRating !== null) {
    items.push({
      filter: "minRating",
      label: t("rating", { stars: formatNumber(minRating, locale) }),
    });
  }
  if (bestSeller) items.push({ filter: "bestSeller", label: t("flags.bestSeller") });

  return (
    <FilterMessages locale={locale}>
      <AppliedChips items={items} />
    </FilterMessages>
  );
}
