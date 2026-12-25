"use client";

import { useInfiniteQuery } from "@tanstack/react-query";
import { parseAsInteger, useQueryState } from "nuqs";
import { type MouseEvent, useEffect, useRef, useState } from "react";
import { lastPage } from "@/lib/listing";

interface ListPage<Item> {
  items: Item[];
  page: number;
  total: number;
}

/** A click the browser should handle itself, such as opening the next page in a new tab. */
const isOwnClick = (event: MouseEvent) =>
  event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey;

/**
 * What a list with Load more does (006 US1, 013 US3). The address's `page` says how many pages are shown; the
 * server drew up to page `shown` and the browser loads the rest. Load more is a real link to the next page, so
 * it works before this code runs; here it appends that page in place and changes the address by replace, so back
 * and reload bring the same list.
 */
export function useLoadMore<Item>({
  queryKey,
  read,
  pageSize,
  total,
  shown,
}: {
  /** The same list from the same first page shares its loaded pages, also after back. */
  queryKey: readonly unknown[];
  read: (page: number) => Promise<ListPage<Item>>;
  pageSize: number;
  /** Everything in the list. */
  total: number;
  /** The last page the server drew. */
  shown: number;
}) {
  const [page, setPage] = useQueryState(
    "page",
    parseAsInteger.withDefault(1).withOptions({ history: "replace", scroll: false }),
  );
  /** Around the list, which is a `ul`. */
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
    queryKey,
    queryFn: ({ pageParam }) => read(pageParam),
    initialPageParam: shown + 1,
    getNextPageParam: (last) =>
      last.page < lastPage(last.total, pageSize) ? last.page + 1 : undefined,
    // Only Load more and an address past the server's pages ask.
    enabled: false,
  });

  const loaded = list.data?.pages ?? [];
  const latestTotal = loaded.at(-1)?.total ?? total;
  const last = lastPage(latestTotal, pageSize);
  // Pages from an earlier visit stay loaded but are shown only as far as the address says.
  const visible = Math.min(Math.max(shown, page), last);
  const extra = loaded.slice(0, visible - shown).flatMap((each) => each.items);
  const busy = list.isFetching;
  const missing = visible - shown - loaded.length;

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

  return {
    box,
    /** What the browser loaded, after the server's cards. */
    extra,
    /** How many placeholder cards follow them. */
    placeholders: waitingAt === visible ? Math.min(pageSize, latestTotal - visible * pageSize) : 0,
    /** For MoreLink. Null on the last page. */
    link:
      visible < last ? { page: visible, busy, failed: list.isError && !busy, onClick: more } : null,
  };
}
