"use client";

import { createApi } from "@dar-khadija/api-client";
import type { Locale } from "@dar-khadija/i18n";
import { Stagger, StaggerItem } from "@dar-khadija/motion";
import { Button } from "@dar-khadija/ui";
import { useInfiniteQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { parseAsInteger, useQueryState } from "nuqs";
import { type MouseEvent, type ReactNode, useEffect, useRef, useState } from "react";
import {
  LISTING_PAGE_SIZE,
  type ListQuery,
  lastPage,
  listingQuery,
  type ProductPage,
} from "@/lib/listing";
import { StoreProductCard } from "../StoreProductCard";
import { cellClass, gridClass } from "./grid";
import { SkeletonCard } from "./SkeletonCard";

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

/** A click the browser should handle itself, such as opening the next page in a new tab. */
const isOwnClick = (event: MouseEvent) =>
  event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey;

/**
 * The listing's grid and its Load more (006 US1). The address's `page` says how many pages are shown;
 * the server drew the first `shown` of them and the browser loads the rest. Load more is a real link to
 * `?page=n+1`, so it works before this code runs; here it appends the next page in place and changes
 * the address by replace, so back and reload bring the same list.
 */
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
  const [page, setPage] = useQueryState(
    "page",
    parseAsInteger.withDefault(1).withOptions({ history: "replace", scroll: false }),
  );
  const box = useRef<HTMLDivElement>(null);
  /** The list item to focus once the next page is drawn. */
  const focusFrom = useRef<number | null>(null);
  /**
   * The page count when Load more was pressed. Until the next page is drawn, placeholder cards hold its
   * place: they push what follows down while the press still excuses it, and the cards then take their
   * place as new elements, so nothing on screen moves however long the page takes (006 SC-001, CLS 0).
   */
  const [waitingAt, setWaitingAt] = useState<number | null>(null);

  const list = useInfiniteQuery({
    // The same list from the same first page shares its loaded pages, also after back.
    queryKey: ["listing", listingQuery(locale, { ...query, page: shown })],
    queryFn: ({ pageParam }) => readPage(locale, query, pageParam),
    initialPageParam: shown + 1,
    getNextPageParam: (last) => (last.page < lastPage(last.total) ? last.page + 1 : undefined),
    // Only Load more and an address past the server's pages ask.
    enabled: false,
  });

  const loaded = list.data?.pages ?? [];
  const latestTotal = loaded.at(-1)?.total ?? total;
  const last = lastPage(latestTotal);
  // Pages from an earlier visit stay loaded but are shown only as far as the address says.
  const visible = Math.min(Math.max(shown, page), last);
  const extra = loaded.slice(0, visible - shown).flatMap((each) => each.items);
  const busy = list.isFetching;
  const missing = visible - shown - loaded.length;
  const failed = list.isError && !busy;
  const placeholders =
    waitingAt === visible
      ? Math.min(LISTING_PAGE_SIZE, latestTotal - visible * LISTING_PAGE_SIZE)
      : 0;

  // An address like ?page=7 when the server drew 5: load 6 and 7 here, one after the other.
  useEffect(() => {
    if (missing > 0 && !busy && !list.isError && (loaded.length === 0 || list.hasNextPage))
      void list.fetchNextPage();
  }, [missing, busy, list, loaded.length]);

  // The first new card takes the focus, without moving the page: it is where Load more was.
  useEffect(() => {
    if (focusFrom.current === null) return;
    const item = box.current?.querySelector("ul")?.children[focusFrom.current];
    if (!item) return;
    focusFrom.current = null;
    item.querySelector<HTMLElement>("a:not([aria-hidden])")?.focus({ preventScroll: true });
  }, [extra.length]);

  async function more(event: MouseEvent) {
    if (isOwnClick(event)) return;
    event.preventDefault();
    if (busy) return;
    const next = visible + 1;
    focusFrom.current = box.current?.querySelector("ul")?.children.length ?? null;
    if (loaded.length < next - shown) {
      setWaitingAt(visible);
      const result = await list.fetchNextPage();
      if (result.isError) {
        focusFrom.current = null;
        setWaitingAt(null);
        return;
      }
    }
    await setPage(next);
  }

  const href = `${path}?${new URLSearchParams({ ...params, page: String(visible + 1) })}`;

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
      {visible < last && (
        // A new block for each page: the old one leaves as the cards arrive instead of being pushed
        // down, which counts as a layout shift once the page takes longer than half a second to load.
        <div key={visible} className="grid justify-items-center gap-3">
          {failed && (
            <p role="alert" className="text-body-sm text-danger">
              {t("moreFailed")}
            </p>
          )}
          <Button
            variant="outline"
            size="lg"
            href={href}
            prefetch={false}
            loading={busy}
            onClick={more as never}
          >
            {t("more")}
          </Button>
          <p role="status" className="sr-only">
            {busy ? t("moreLoading") : ""}
          </p>
        </div>
      )}
    </div>
  );
}
