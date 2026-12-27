import { BreadcrumbJsonLd } from "@/lib/seo/jsonld";
import type { components } from "@dar-khadija/api-client";
import { formatNumber, type Locale } from "@dar-khadija/i18n";
import { Breadcrumbs, Button } from "@dar-khadija/ui";
import { getTranslations } from "next-intl/server";
import { NuqsAdapter } from "nuqs/adapters/next/app";
import type { ReactNode } from "react";
import { type MoreOptions, ProductGrid } from "./ProductGrid";

type Product = components["schemas"]["ProductCardView"];

export interface ListingPageProps {
  locale: Locale;
  /** From the home page down to this page, which has no link. */
  breadcrumbs: { label: string; href?: string }[];
  title: string;
  /** Every product in the list, not only those on this page. */
  count: number;
  description?: string | null;
  /** Sub-category chips, quick chips and sort (US1, US5). */
  toolbar?: ReactNode;
  /** The button that opens the filter drawer (008 US2). */
  filters?: ReactNode;
  /** The filters that are on, each with a way to take it off (008 US2). */
  applied?: ReactNode;
  /** A line under the count, such as "did you mean" on the search page. */
  notice?: ReactNode;
  /** The cards the server drew: every page up to the one in the address. */
  products: Product[];
  /** Load more under the grid (US1). */
  more?: MoreOptions;
  /** Anything else under the grid. */
  footer?: ReactNode;
  /** When a filter is on: an empty list says nothing matches and leads here, the list without filters. */
  clearChoicesHref?: string;
  /** What an empty list without filters shows, in place of the usual words. */
  empty?: ReactNode;
}

/** The frame shared by a category, /new, /best-sellers (006 FR-002, FR-008) and the search page (008). */
export async function ListingPage({
  locale,
  breadcrumbs,
  title,
  count,
  description,
  toolbar,
  filters,
  applied,
  notice,
  products,
  more,
  footer,
  clearChoicesHref,
  empty,
}: ListingPageProps) {
  const t = await getTranslations({ locale, namespace: "storefront.listing" });

  return (
    <NuqsAdapter>
      <div className="mx-auto grid max-w-max grid-cols-1 gap-8 px-4 pt-8 pb-16 md:px-6 lg:pb-24">
        {more && (
          <BreadcrumbJsonLd
            items={breadcrumbs.map((item) => ({ ...item, href: item.href ?? more.path }))}
          />
        )}
        <Breadcrumbs items={breadcrumbs} locale={locale} />
        <header className="grid gap-2">
          <h1 className="font-display text-display-lg wrap-anywhere text-ink-heading">{title}</h1>
          <p className="text-body-sm text-ink-muted">
            {t("count", { count, shown: formatNumber(count, locale) })}
          </p>
          {notice}
          {description && <p className="max-w-140 wrap-anywhere md:text-body-lg">{description}</p>}
        </header>
        {(toolbar || filters) && (
          <div role="group" aria-label={t("toolbar")} className="flex flex-wrap items-end gap-3">
            {toolbar}
            {filters}
          </div>
        )}
        {applied}
        {/* Dims while a new sort or chip is drawn (ResultsPending). */}
        <div className="grid gap-8 transition-opacity duration-200 group-has-[[data-results-pending]]/shop:opacity-50 motion-reduce:transition-none">
          {products.length ? (
            <>
              <ProductGrid products={products} locale={locale} label={t("products")} more={more} />
              {footer}
            </>
          ) : empty && !clearChoicesHref ? (
            empty
          ) : (
            <section className="grid justify-items-center gap-4 rounded-xl bg-surface-sunken px-6 py-16 text-center">
              <h2 className="font-display text-heading-2 text-ink-heading">
                {t(clearChoicesHref ? "noMatch" : "empty")}
              </h2>
              <p className="max-w-115">{t(clearChoicesHref ? "noMatchLead" : "emptyLead")}</p>
              <Button href={clearChoicesHref ?? `/${locale}/new`} prefetch={false} size="lg">
                {t(clearChoicesHref ? "clearChoices" : "emptyAction")}
              </Button>
            </section>
          )}
        </div>
      </div>
    </NuqsAdapter>
  );
}
