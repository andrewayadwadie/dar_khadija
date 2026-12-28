import { isLocale } from "@dar-khadija/i18n";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound, permanentRedirect } from "next/navigation";
import { AppliedFilters, preloadApplied } from "@/components/filters/AppliedFilters";
import { FilterButton } from "@/components/filters/FilterButton";
import { FilterMessages } from "@/components/filters/FilterMessages";
import { ListingPage } from "@/components/listing/ListingPage";
import { QuickChips } from "@/components/listing/QuickChips";
import { SortSelect } from "@/components/listing/SortSelect";
import { SubcategoryChips } from "@/components/listing/SubcategoryChips";
import { getCategoryPage, getProducts } from "@/lib/api";
import { lastPage, readPage, SERVER_PAGES } from "@/lib/listing";
import {
  choiceParams,
  choiceQuery,
  clearChoicesHref,
  countFilters,
  loadListingChoices,
} from "@/lib/listing-params";
import { categoryPicture } from "@/lib/seo/category-picture";
import { createListingMetadata } from "@/lib/metadata";

type Props = PageProps<"/[locale]/c/[slug]">;
type Search = Awaited<Props["searchParams"]>;

/** REFRESH_SECONDS in lib/api.ts. Next.js reads only a number written here. */
export const revalidate = 25;

/** The same query on another address, for an old slug. */
function withQuery(path: string, search: Search) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(search))
    for (const each of [value ?? []].flat()) query.append(key, each);
  const text = query.toString();
  return text ? `${path}?${text}` : path;
}

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const [{ locale, slug }, search] = await Promise.all([params, searchParams]);
  const page = readPage(search.page);
  if (!isLocale(locale) || !page) return {};
  const category = (await getCategoryPage(locale, slug))?.category;
  if (!category) return {};
  return createListingMetadata(locale, {
    title: category.name,
    categoryImage: await categoryPicture(category.slug),
    seoTitle: category.seo.title,
    description: category.seo.description ?? category.description,
    path: `/c/${category.slug}`,
    page,
    filtered: countFilters(loadListingChoices(search)) > 0,
  });
}

/**
 * A category with its children's products, in the dashboard's order unless the shopper sorts (006 US1,
 * US5). The address's page says how many pages are shown: the server draws up to five of them and Load
 * more the rest. The sort and filters in the address apply to every page.
 */
export default async function CategoryPage({ params, searchParams }: Props) {
  const [{ locale, slug }, search] = await Promise.all([params, searchParams]);
  const page = readPage(search.page);
  if (!isLocale(locale) || !page) notFound();
  setRequestLocale(locale);

  const answer = await getCategoryPage(locale, slug);
  if (answer?.redirectTo) permanentRedirect(withQuery(`/${locale}/c/${answer.redirectTo}`, search));
  const category = answer?.category;
  if (!category) notFound();

  const choices = loadListingChoices(search);
  const list = { category: category.slug, ...choiceQuery(choices) };
  preloadApplied(locale, choices, list);
  const shown = Math.min(page, SERVER_PAGES);
  const [t, ...pages] = await Promise.all([
    getTranslations({ locale, namespace: "storefront" }),
    ...Array.from({ length: shown }, (_, index) =>
      getProducts(locale, { ...list, categoryId: category.id, page: index + 1 }),
    ),
  ]);
  // Hidden between the two reads.
  if (pages.some((each) => !each)) notFound();
  const total = pages[0]?.total ?? 0;
  if (page > lastPage(total)) notFound();
  const path = `/${locale}/c/${category.slug}`;

  return (
    <ListingPage
      locale={locale}
      breadcrumbs={[
        { label: t("nav.home"), href: `/${locale}` },
        // The category itself comes last, without a link.
        ...category.breadcrumbs.map((crumb) =>
          crumb.id === category.id
            ? { label: crumb.name }
            : { label: crumb.name, href: `/${locale}/c/${crumb.slug}` },
        ),
      ]}
      title={category.name}
      count={total}
      description={category.description}
      toolbar={
        <>
          <SubcategoryChips locale={locale} category={category} items={category.children} />
          <QuickChips />
          <SortSelect />
        </>
      }
      filters={
        <FilterMessages locale={locale}>
          <FilterButton locale={locale} scope={{ category: category.slug }} />
        </FilterMessages>
      }
      applied={<AppliedFilters locale={locale} choices={choices} query={list} />}
      products={pages.flatMap((each) => each?.items ?? [])}
      more={{ query: list, path, params: choiceParams(choices), total, shown }}
      clearChoicesHref={clearChoicesHref(path, choices)}
    />
  );
}
