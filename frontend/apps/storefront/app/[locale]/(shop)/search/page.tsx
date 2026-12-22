import { isLocale, type Locale } from "@dar-khadija/i18n";
import { Button } from "@dar-khadija/ui";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { AppliedFilters, preloadApplied } from "@/components/filters/AppliedFilters";
import { FilterButton } from "@/components/filters/FilterButton";
import { FilterMessages } from "@/components/filters/FilterMessages";
import { ListingPage } from "@/components/listing/ListingPage";
import { QuickChips } from "@/components/listing/QuickChips";
import { SortSelect } from "@/components/listing/SortSelect";
import { CategoryLinks } from "@/components/search/CategoryLinks";
import { LogSearch } from "@/components/search/LogSearch";
import { getProducts, isRateLimited } from "@/lib/api";
import { lastPage, type ListChoices, readPage, SERVER_PAGES } from "@/lib/listing";
import {
  choiceParams,
  choiceQuery,
  clearChoicesHref,
  type ListingChoices,
  loadListingChoices,
} from "@/lib/listing-params";

type Props = PageProps<"/[locale]/search">;

/** Her text, the name of the tag she followed, or everything. A tag the shop no longer has is a plain search. */
function titleOf(
  t: Awaited<ReturnType<typeof getTranslations<"storefront.search">>>,
  { q, tag }: ListingChoices,
  tagName?: string | null,
) {
  if (q) return t("resultsFor", { text: q });
  if (tag) return tagName ?? t("title");
  return t("everything");
}

/** Every address here is one shopper's own, so search engines follow its links but do not list it. */
export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const [{ locale }, search] = await Promise.all([params, searchParams]);
  if (!isLocale(locale)) return {};
  const t = await getTranslations({ locale, namespace: "storefront.search" });
  const choices = loadListingChoices(search);
  // The page asks for the same list, which is read once. When that fails, the page says so itself.
  const tagName =
    choices.tag && !choices.q
      ? await getProducts(locale, { ...choiceQuery(choices), page: 1 }).then(
          (list) => list?.tagName,
          () => null,
        )
      : null;
  return {
    title: titleOf(t, choices, tagName),
    description: t("description"),
    robots: { index: false, follow: true },
  };
}

/** Null when she searched too often for the moment; the API's limit counts per shopper. */
async function readPages(locale: Locale, query: ListChoices, shown: number) {
  try {
    return await Promise.all(
      Array.from({ length: shown }, (_, index) =>
        getProducts(locale, { ...query, page: index + 1 }),
      ),
    );
  } catch (error) {
    if (isRateLimited(error)) return null;
    throw error;
  }
}

/** A calm block in the middle of the page, where the grid would be. */
function Notice({ title, lead, children }: { title: string; lead: string; children?: ReactNode }) {
  return (
    <section className="grid justify-items-center gap-4 rounded-xl bg-surface-sunken px-6 py-16 text-center">
      <h2 className="font-display text-heading-2 wrap-anywhere text-ink-heading">{title}</h2>
      <p className="max-w-115">{lead}</p>
      {children}
    </section>
  );
}

/**
 * Everything a search finds (008 US1), the pieces of one tag (US3), or the whole shop without either, with
 * the sort, the filters and Load more of every listing. Always drawn fresh: what people type is never kept on the storefront.
 */
export default async function SearchPage({ params, searchParams }: Props) {
  const [{ locale }, search] = await Promise.all([params, searchParams]);
  const page = readPage(search.page);
  if (!isLocale(locale) || !page) notFound();
  setRequestLocale(locale);

  const choices = loadListingChoices(search);
  const query = choiceQuery(choices);
  preloadApplied(locale, choices, query);
  const shown = Math.min(page, SERVER_PAGES);
  const [t, words, pages] = await Promise.all([
    getTranslations({ locale, namespace: "storefront" }),
    getTranslations({ locale, namespace: "storefront.search" }),
    readPages(locale, query, shown),
  ]);
  const path = `/${locale}/search`;
  const address = choiceParams(choices);
  const tagName = pages?.[0]?.tagName;
  const title = titleOf(words, choices, tagName);
  // The tag's name is here as well, because with a text the title is about the text.
  const breadcrumbs = [
    { label: t("nav.home"), href: `/${locale}` },
    ...(tagName
      ? [{ label: t("search.title"), href: path }, { label: tagName }]
      : [{ label: t("search.title") }]),
  ];

  if (!pages) {
    return (
      <div className="mx-auto grid max-w-max grid-cols-1 gap-8 px-4 pt-8 pb-16 md:px-6 lg:pb-24">
        <h1 className="font-display text-display-lg wrap-anywhere text-ink-heading">{title}</h1>
        <Notice title={t("search.busy")} lead={t("search.busyLead")}>
          <Button
            href={`${path}?${new URLSearchParams(address)}`}
            prefetch={false}
            variant="secondary"
          >
            {t("search.retry")}
          </Button>
        </Notice>
      </div>
    );
  }

  const [first] = pages;
  const total = first?.total ?? 0;
  if (page > lastPage(total)) notFound();
  const { didYouMean } = first ?? {};

  return (
    <>
      {choices.q && <LogSearch text={choices.q} locale={locale} />}
      <ListingPage
        locale={locale}
        breadcrumbs={breadcrumbs}
        title={title}
        count={total}
        notice={
          didYouMean && (
            <p>
              {t("search.didYouMean")}{" "}
              <Link
                href={`${path}?${new URLSearchParams({ ...address, q: didYouMean })}`}
                prefetch={false}
                className="font-semibold text-accent-text underline underline-offset-4"
              >
                {didYouMean}
              </Link>
            </p>
          )
        }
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
              scope={{ tag: choices.tag ?? undefined, q: choices.q || undefined }}
            />
          </FilterMessages>
        }
        applied={<AppliedFilters locale={locale} choices={choices} query={query} />}
        products={pages.flatMap((each) => each?.items ?? [])}
        more={{ query, path, params: address, total, shown }}
        clearChoicesHref={clearChoicesHref(path, choices)}
        empty={
          choices.q && (
            <Notice title={t("search.none", { text: choices.q })} lead={t("search.noneLead")}>
              <CategoryLinks locale={locale} />
            </Notice>
          )
        }
      />
    </>
  );
}
