import type { Locale } from "@dar-khadija/i18n";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { getProducts } from "@/lib/api";
import { lastPage, readPage, SERVER_PAGES } from "@/lib/listing";
import {
  choiceParams,
  choiceQuery,
  clearChoicesHref,
  type ListingChoices,
} from "@/lib/listing-params";
import { AppliedFilters, preloadApplied } from "../filters/AppliedFilters";
import { FilterButton } from "../filters/FilterButton";
import { FilterMessages } from "../filters/FilterMessages";
import { ListingPage } from "./ListingPage";
import { QuickChips } from "./QuickChips";
import { SortSelect } from "./SortSelect";

const texts = { "best-sellers": "bestSellers", new: "newIn" } as const;
const paths = { "best-sellers": "/best-sellers", new: "/new" } as const;

/**
 * /best-sellers or /new: a list across every category, in the category page's frame with Load more, the
 * sort and the filters. The address's page says how many pages are shown, as on a category.
 */
export async function CollectionPage({
  locale,
  collection,
  page: query,
  choices,
}: {
  locale: Locale;
  collection: "best-sellers" | "new";
  /** The `page` in the address, not yet checked. */
  page: string | string[] | undefined;
  /** The sort and filters in the address. */
  choices: ListingChoices;
}) {
  const page = readPage(query);
  if (!page) notFound();
  const list = { collection, ...choiceQuery(choices) };
  preloadApplied(locale, choices, list);
  const shown = Math.min(page, SERVER_PAGES);
  const [t, ...pages] = await Promise.all([
    getTranslations({ locale, namespace: "storefront" }),
    ...Array.from({ length: shown }, (_, index) =>
      getProducts(locale, { ...list, page: index + 1 }),
    ),
  ]);
  const total = pages[0]?.total ?? 0;
  if (page > lastPage(total)) notFound();
  const title = t(`${texts[collection]}.title`);
  const path = `/${locale}${paths[collection]}`;

  return (
    <ListingPage
      locale={locale}
      breadcrumbs={[{ label: t("nav.home"), href: `/${locale}` }, { label: title }]}
      title={title}
      count={total}
      description={t(`${texts[collection]}.lead`)}
      toolbar={
        <>
          <QuickChips />
          <SortSelect />
        </>
      }
      filters={
        <FilterMessages locale={locale}>
          <FilterButton
            locale={locale}
            scope={{ collection }}
            // Every product there is a best seller already.
            hide={collection === "best-sellers" ? ["bestSeller"] : undefined}
          />
        </FilterMessages>
      }
      applied={<AppliedFilters locale={locale} choices={choices} query={list} />}
      products={pages.flatMap((each) => each?.items ?? [])}
      more={{ query: list, path, params: choiceParams(choices), total, shown }}
      clearChoicesHref={clearChoicesHref(path, choices)}
    />
  );
}
