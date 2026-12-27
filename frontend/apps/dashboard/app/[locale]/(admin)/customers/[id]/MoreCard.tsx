"use client";

import { Button, Skeleton } from "@dar-khadija/ui";
import {
  type InfiniteData,
  type QueryFunctionContext,
  type QueryKey,
  useInfiniteQuery,
  type UseInfiniteQueryResult,
} from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { type ReactNode, useEffect, useRef } from "react";
import { Card } from "@/components/Card";
import { LoadError } from "@/components/PageGuard";

/** So many at first, and with each "show more". */
export const PAGE_SIZE = 5;

interface Page<Row> {
  items: Row[];
  page: number;
  pageSize: number;
  total: number;
}

/** A question of the generated client, for one page. */
interface Asked<Row, Key extends QueryKey> {
  queryKey: Key;
  queryFn: (context: QueryFunctionContext<Key>) => Promise<Page<Row>> | Page<Row>;
}

/**
 * A list that grows by a page at a time.
 * @param queryKey must not hold anything about her but her number in the database.
 */
export function usePages<Row, Key extends QueryKey>(
  queryKey: QueryKey,
  ask: (page: number) => Asked<Row, Key>,
  enabled: boolean,
) {
  return useInfiniteQuery({
    queryKey,
    queryFn: async ({ pageParam, client, signal, meta }) => {
      const { queryKey, queryFn } = ask(pageParam);
      return queryFn({ client, signal, meta, queryKey } as QueryFunctionContext<Key>);
    },
    initialPageParam: 1,
    getNextPageParam: ({ page, pageSize, total }) =>
      page * pageSize < total ? page + 1 : undefined,
    // Colleagues work on the same orders and messages.
    staleTime: 0,
    enabled,
  });
}

export interface MoreCardProps<Row> {
  title: string;
  lead?: string;
  list: UseInfiniteQueryResult<InfiniteData<Page<Row>>>;
  rowKey: (row: Row) => number;
  empty: string;
  /** Draws the rows, as a list or a table. */
  children: (rows: Row[]) => ReactNode;
}

/** One of the lists of a customer: it loads, fails and grows without the others. */
export function MoreCard<Row>({ title, lead, list, rowKey, empty, children }: MoreCardProps<Row>) {
  const t = useTranslations("dashboard.customers.customer");
  const around = useRef<HTMLDivElement>(null);
  /** Where the new rows begin, while she waits for them. */
  const from = useRef<number>(undefined);
  // One that came in between two pages moves the others down, and the last of a page is on the next one too.
  const rows = [
    ...new Map(
      (list.data?.pages ?? []).flatMap(({ items }) => items).map((row) => [rowKey(row), row]),
    ).values(),
  ];
  const count = rows.length;

  // She reads on where the new rows begin. With the last of them the button is gone, and the focus with it.
  useEffect(() => {
    if (from.current === undefined || count <= from.current) return;
    const first = around.current?.querySelectorAll<HTMLElement>("tbody > tr, li")[from.current];
    from.current = undefined;
    const target = first?.querySelector<HTMLElement>("a") ?? first;
    if (target === first) target?.setAttribute("tabindex", "-1");
    target?.focus({ preventScroll: true });
  }, [count]);

  return (
    <Card title={title} lead={lead}>
      {list.isLoadingError ? (
        <LoadError onRetry={() => void list.refetch()} />
      ) : !list.data ? (
        <Skeleton className="h-40 rounded-md!" />
      ) : count === 0 ? (
        <p className="text-body text-ink-muted">{empty}</p>
      ) : (
        <div ref={around} className="grid min-w-0 grid-cols-1 gap-4">
          {children(rows)}
          {list.isFetchNextPageError && <LoadError onRetry={() => void list.fetchNextPage()} />}
          {list.hasNextPage && !list.isFetchNextPageError && (
            <Button
              variant="outline"
              size="sm"
              className="justify-self-start"
              loading={list.isFetchingNextPage}
              onClick={() => {
                from.current = count;
                void list.fetchNextPage();
              }}
            >
              {t("more")}
              <span className="sr-only">: {title}</span>
            </Button>
          )}
        </div>
      )}
    </Card>
  );
}
