"use client";

import { createApi } from "@dar-khadija/api-client";
import type { Locale } from "@dar-khadija/i18n";
import { Stagger, StaggerItem } from "@dar-khadija/motion";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { LISTING_PAGE_SIZE, type ListQuery, listingQuery, type ProductPage } from "@/lib/listing";
import { StoreProductCard } from "../StoreProductCard";
import { cellClass, gridClass } from "./grid";
import { MoreLink } from "./MoreLink";
import { SkeletonCard } from "./SkeletonCard";
import { useLoadMore } from "./use-load-more";

export interface LoadMoreProps {
  locale: Locale;
  /** The list without its page. */
  query: ListQuery;
  /** The listing's address without a query. */
  path: string;
  /** The rest of the address (sort, chips), kept in the link to the next page. */
  params?: Record<string, string>;
  /** Every product in the list. */
  total: number;
  /** How many pages the server drew: pages 1 to `shown` are the children. */
  shown: number;
  /** The grid's accessible name. */
  label: string;
  /** The cards the server drew, each in its own list item. */
  children: ReactNode;
}

/** One page through the storefront's own /api, which forwards it to the API. */
async function readPage(locale: Locale, query: ListQuery, page: number): Promise<ProductPage> {
  const { data } = await createApi(window.location.origin).GET("/api/v1/products", {
    params: { query: listingQuery(locale, { ...query, page }) },
  });
  if (!Array.isArray(data?.items)) throw new Error("The API sent no products.");
  return data;
}

/** The listing's grid and its Load more (006 US1). */
export function LoadMore({
  locale,
  query,
  path,
  params,
  total,
  shown,
  label,
  children,
}: LoadMoreProps) {
  const t = useTranslations("storefront.listing");
  const { box, extra, placeholders, link } = useLoadMore({
    queryKey: ["listing", listingQuery(locale, { ...query, page: shown })],
    read: (page) => readPage(locale, query, page),
    pageSize: LISTING_PAGE_SIZE,
    total,
    shown,
  });

  return (
    <div ref={box} className="grid gap-8">
      <Stagger as="ul" className={gridClass} aria-label={label}>
        {children}
        {extra.map((product) => (
          <StaggerItem as="li" key={product.id} className={cellClass}>
            <StoreProductCard product={product} locale={locale} headingLevel={2} />
          </StaggerItem>
        ))}
        {Array.from({ length: placeholders }, (_, index) => (
          <SkeletonCard key={`waiting-${index}`} />
        ))}
      </Stagger>
      {link && (
        <MoreLink
          key={link.page}
          link={link}
          path={path}
          params={params}
          texts={{ more: t("more"), loading: t("moreLoading"), failed: t("moreFailed") }}
        />
      )}
    </div>
  );
}
