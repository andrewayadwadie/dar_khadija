"use client";

import { Button, Skeleton, useLocale } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { Card } from "@/components/Card";
import { LoadError } from "@/components/PageGuard";
import { OrderStatus } from "../orders/columns";
import { filtersPath, statuses } from "../orders/filters";
import { useOrderCounts } from "../orders/use-order-counts";

/** How many orders have each status now, whatever period she looks at. Each opens the list with them. */
export function StatusStrip() {
  const t = useTranslations("dashboard");
  const { lang, num } = useLocale();
  const { data, isLoadingError, refetch } = useOrderCounts();
  const orders = `/${lang}/orders`;

  return (
    <Card
      title={t("overview.byStatus")}
      lead={t("overview.rightNow")}
      action={
        <Button href={orders} variant="link">
          {t("overview.allOrders")}
        </Button>
      }
    >
      {isLoadingError ? (
        <LoadError onRetry={() => void refetch()} />
      ) : (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-7">
          {statuses.map((status) => {
            const count = data && num(data.byStatus[status] ?? 0);
            return (
              <li key={status} className="grid">
                <Link
                  href={filtersPath(orders, { status, page: 1 })}
                  prefetch={false}
                  aria-label={
                    count === undefined
                      ? t(`orders.statuses.${status}`)
                      : t("overview.statusTile", {
                          status: t(`orders.statuses.${status}`),
                          n: count,
                        })
                  }
                  className="grid content-start justify-items-start gap-2 rounded-md border border-line p-3 transition-colors duration-fast hover:border-line-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                >
                  {/* The space keeps the two apart where they are read as one text. */}
                  <OrderStatus status={status} />{" "}
                  <span className="font-display text-heading-3 text-ink-heading tabular-nums">
                    {count ?? <Skeleton className="h-[1lh] w-10" />}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
