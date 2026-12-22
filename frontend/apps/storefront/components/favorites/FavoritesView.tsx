"use client";

import type { Locale } from "@dar-khadija/i18n";
import { Stagger, StaggerItem } from "@dar-khadija/motion";
import { Button, Icon } from "@dar-khadija/ui";
import { type InfiniteData, useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useLayoutEffect, useRef, useState } from "react";
import { useSavedProducts } from "@/lib/shop/ShopProvider";
import type { FavoritesPage } from "@/lib/shop/shopStore";
import { FavoriteButton } from "../card/FavoriteButton";
import { cellClass, gridClass } from "../listing/grid";
import { SkeletonCard } from "../listing/SkeletonCard";
import { StoreProductCard } from "../StoreProductCard";
import { MoveToBag } from "./MoveToBag";

type Product = FavoritesPage["items"][number];

export function FavoritesView({ locale }: { locale: Locale }) {
  const t = useTranslations("storefront.favorites");
  const listing = useTranslations("storefront.listing");
  const saved = useSavedProducts();
  const queryClient = useQueryClient();
  const queryKey = ["favorites", locale] as const;
  const list = useInfiniteQuery({
    queryKey,
    queryFn: ({ pageParam, signal }) => saved.read(locale, pageParam, signal),
    initialPageParam: 1,
    getNextPageParam: ({ page, pageSize, total }) =>
      page * pageSize < total ? page + 1 : undefined,
    staleTime: 0,
    gcTime: 0,
    refetchOnWindowFocus: "always",
  });

  const cards = new Map<number, Product>();
  for (const page of list.data?.pages ?? []) {
    for (const card of page.items) {
      if (!cards.has(card.id)) cards.set(card.id, card);
    }
  }
  const items = [...cards.values()];
  const root = useRef<HTMLDivElement>(null);
  const [pending, setPending] = useState<ReadonlySet<number>>(new Set());
  const removing = useRef(new Set<number>());
  const [message, setMessage] = useState("");
  const focus = useRef<{ id: number; when: "removed" | "loaded"; neighbour?: number } | null>(null);

  function itemLink(id: number) {
    return root.current?.querySelector<HTMLElement>(`[data-favorite="${id}"] h2 a`);
  }

  useLayoutEffect(() => {
    const next = focus.current;
    if (!next) return;
    if (next.when === "removed" && cards.has(next.id)) return;
    const target =
      next.when === "loaded"
        ? itemLink(next.id)
        : ((next.neighbour === undefined ? undefined : itemLink(next.neighbour)) ??
          root.current?.querySelector<HTMLElement>(
            "[data-favorites-empty] a, [data-favorites-more]",
          ));
    if (target) {
      focus.current = null;
      target.focus();
    }
  });

  async function remove(product: Product, moved: boolean) {
    const { id, name } = product;
    if (removing.current.has(id)) return;
    removing.current.add(id);
    setPending(new Set(removing.current));
    const row = itemLink(id)?.closest("li");

    try {
      if (!(await saved.remove(id))) return;
      // An older response might still contain this card. Refresh the loaded pages after taking it out,
      // since every page boundary shifts when a favourite is removed.
      await queryClient.cancelQueries({ queryKey, exact: true });
      const at = items.findIndex((item) => item.id === id);
      const active = document.activeElement;
      if (row?.contains(active) || active === document.body) {
        focus.current = {
          id,
          when: "removed",
          neighbour: (items[at + 1] ?? items[at - 1])?.id,
        };
      }
      queryClient.setQueryData<InfiniteData<FavoritesPage>>(
        queryKey,
        (data) =>
          data && {
            ...data,
            pages: data.pages.map((page) => ({
              ...page,
              items: page.items.filter((item) => item.id !== id),
            })),
          },
      );
      setMessage(t(moved ? "moved" : "removed", { name }));
      void queryClient.invalidateQueries({ queryKey, exact: true });
    } finally {
      removing.current.delete(id);
      setPending(new Set(removing.current));
    }
  }

  async function more() {
    if (list.isFetching) return;
    const active = document.activeElement;
    const result = await list.fetchNextPage();
    if (document.activeElement !== active && document.activeElement !== document.body) return;
    const firstNew = result.data?.pages.at(-1)?.items.find(({ id }) => !cards.has(id));
    if (firstNew && !result.isFetchNextPageError) {
      const target = itemLink(firstNew.id);
      if (target) target.focus();
      else focus.current = { id: firstNew.id, when: "loaded" };
    }
  }

  return (
    <div ref={root} className="grid gap-8">
      {list.isPending && (
        <>
          <p role="status" className="sr-only">
            {t("loading")}
          </p>
          <ul className={gridClass} aria-hidden>
            {Array.from({ length: 4 }, (_, index) => (
              <SkeletonCard key={index} />
            ))}
          </ul>
        </>
      )}
      {list.isError && !list.data && (
        <div role="alert" className="grid justify-items-start gap-3 py-4">
          <p>{t("failed")}</p>
          <Button variant="outline" onClick={() => void list.refetch()}>
            {t("retry")}
          </Button>
        </div>
      )}
      {list.data && items.length === 0 && !list.hasNextPage && (
        <section
          data-favorites-empty
          className="grid justify-items-center gap-4 rounded-xl bg-surface-sunken px-6 py-16 text-center"
        >
          <Icon name="heart" size={40} className="text-ink-muted" />
          <h2 className="font-display text-heading-2 text-ink-heading">{t("empty")}</h2>
          <Button href={`/${locale}/new`}>{t("browse")}</Button>
        </section>
      )}
      {items.length > 0 && (
        <Stagger as="ul" className={gridClass} aria-label={t("title")}>
          {items.map((product, index) => (
            <StaggerItem as="li" key={product.id} className={cellClass}>
              <div data-favorite={product.id}>
                <StoreProductCard
                  product={product}
                  locale={locale}
                  headingLevel={2}
                  eager={index < 2}
                  wishAction={
                    <FavoriteButton
                      productId={product.id}
                      name={product.name}
                      busy={pending.has(product.id)}
                      onRemove={() => void remove(product, false)}
                    />
                  }
                  renderAdd={(props) => (
                    <MoveToBag
                      {...props}
                      removing={pending.has(product.id)}
                      onMove={() => void remove(product, true)}
                    />
                  )}
                />
              </div>
            </StaggerItem>
          ))}
        </Stagger>
      )}
      {list.hasNextPage && (
        <div className="grid justify-items-center gap-3">
          {list.isFetchNextPageError && (
            <p role="alert" className="text-body-sm text-danger">
              {listing("moreFailed")}
            </p>
          )}
          <Button
            data-favorites-more
            variant="outline"
            size="lg"
            loading={list.isFetching}
            onClick={() => void more()}
          >
            {listing("more")}
          </Button>
          <p role="status" className="sr-only">
            {list.isFetchingNextPage ? listing("moreLoading") : ""}
          </p>
        </div>
      )}
      <p role="status" className="sr-only">
        {message}
      </p>
    </div>
  );
}
