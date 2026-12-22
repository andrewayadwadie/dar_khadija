"use client";

import { createApi } from "@dar-khadija/api-client";
import type { Locale } from "@dar-khadija/i18n";
import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useEffect, useMemo, useSyncExternalStore } from "react";
import { SkeletonCard } from "@/components/listing/SkeletonCard";
import {
  parseRecentlyViewed,
  readRecentlyViewedRaw,
  recordRecentlyViewed,
  subscribeRecentlyViewed,
} from "@/lib/recently-viewed";
import { ProductCardsRow, ProductCardsSection, ROW_CLASS } from "./ProductCardsRow";

const noList = () => null;

async function readCards(ids: readonly number[], locale: Locale, signal: AbortSignal) {
  const { data } = await createApi(window.location.origin).GET("/api/v1/products/cards", {
    params: { query: { ids: ids.join(","), lang: locale } },
    signal,
  });
  if (!Array.isArray(data)) throw new Error("No product cards");
  return data;
}

/**
 * "Recently viewed" (007 US6): the products this device opened before this one, newest first. It records
 * the product on the page, then reads fresh cards; hidden or deleted products do not come back. Nothing is
 * drawn on the server, and the row is left out when there is nothing to show.
 */
export function RecentlyViewed({ productId, locale }: { productId: number; locale: Locale }) {
  const t = useTranslations("storefront.product");
  // Only the browser knows the list: the server and the first paint have none.
  const raw = useSyncExternalStore(subscribeRecentlyViewed, readRecentlyViewedRaw, noList);
  const ids = useMemo(
    () => parseRecentlyViewed(raw).filter((id) => id !== productId),
    [raw, productId],
  );

  useEffect(() => {
    recordRecentlyViewed(productId);
  }, [productId]);

  const { data, isError } = useQuery({
    queryKey: ["product-cards", locale, ids] as const,
    queryFn: ({ signal }) => readCards(ids, locale, signal),
    enabled: ids.length > 0,
    staleTime: 60_000,
  });

  if (ids.length === 0 || isError || data?.length === 0) return null;
  return (
    <ProductCardsSection id="recently-viewed" title={t("recentlyViewed")}>
      {data ? (
        <ProductCardsRow products={data} locale={locale} />
      ) : (
        <ul className={ROW_CLASS} aria-busy>
          {ids.map((id) => (
            <SkeletonCard key={id} />
          ))}
        </ul>
      )}
    </ProductCardsSection>
  );
}
