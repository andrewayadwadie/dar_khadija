"use client";

import { ApiError } from "@dar-khadija/api-client";
import type { Locale } from "@dar-khadija/i18n";
import { Alert, Button } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import { useEffect, useRef } from "react";
import { useOrders } from "@/lib/orders/useOrders";
import { OrderCard, OrderCardPlaceholder } from "./OrderCard";
import { OrdersEmpty } from "./OrdersEmpty";

/** Everything on the page of her orders (011, US2). */
export function OrderList({ locale }: { locale: Locale }) {
  const t = useTranslations("storefront.account.orders");
  const account = useTranslations("storefront.account");
  const list = useOrders();
  const cards = useRef<HTMLOListElement>(null);
  /** The place in the list that takes the focus once the next page is drawn. */
  const focusFrom = useRef<number>(undefined);
  const orders = list.data?.pages.flatMap((page) => page.items) ?? [];

  useEffect(() => {
    if (focusFrom.current === undefined) return;
    const link = cards.current?.children[focusFrom.current]?.querySelector("a");
    if (!link) return;
    focusFrom.current = undefined;
    // The first new order is where the button was.
    link.focus({ preventScroll: true });
  }, [orders.length]);

  if (!list.data) {
    // After a 401 she is already on her way to the sign-in.
    if (!list.error || (list.error instanceof ApiError && list.error.status === 401))
      return (
        <div className="grid gap-4">
          <p role="status" className="sr-only">
            {t("loading")}
          </p>
          <Placeholders count={3} />
        </div>
      );
    return (
      <>
        <Alert tone="danger">{t("failed")}</Alert>
        <Button
          variant="outline"
          className="justify-self-start"
          onClick={() => void list.refetch()}
        >
          {account("retry")}
        </Button>
      </>
    );
  }

  const last = list.data.pages.at(-1);
  if (!last || orders.length === 0) return <OrdersEmpty locale={locale} />;

  async function more() {
    if (list.isFetchingNextPage) return;
    focusFrom.current = orders.length;
    const { isFetchNextPageError } = await list.fetchNextPage();
    if (isFetchNextPageError) focusFrom.current = undefined;
  }

  return (
    <div className="grid gap-4">
      <ol ref={cards} className="grid gap-4">
        {orders.map((order) => (
          <OrderCard key={order.orderNumber} order={order} locale={locale} />
        ))}
      </ol>
      {/* They hold the place of the next orders from the press on, so nothing moves when these arrive. */}
      {list.isFetchingNextPage && (
        <Placeholders count={Math.min(last.pageSize, last.total - orders.length)} />
      )}
      {list.isFetchNextPageError && <Alert tone="danger">{t("moreFailed")}</Alert>}
      {list.hasNextPage && (
        <Button
          variant="outline"
          className="justify-self-center"
          loading={list.isFetchingNextPage}
          onClick={() => void more()}
        >
          {t("more")}
        </Button>
      )}
    </div>
  );
}

const Placeholders = ({ count }: { count: number }) =>
  Array.from({ length: Math.max(count, 0) }, (_, index) => <OrderCardPlaceholder key={index} />);
