"use client";

import { type components, useApi } from "@dar-khadija/api-client";
import { formatShortDate, formatTime } from "@dar-khadija/i18n";
import { useLocale } from "@dar-khadija/ui";
import { keepPreviousData } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { type Column, DataTable } from "@/components/DataTable";
import { OrderStatus } from "../../../orders/columns";
import { PAGE_SIZE, pageOf, pagePath } from "./pages";
import { ReportSection } from "./ReportSection";

type Use = components["schemas"]["CouponUseRow"];

/** The orders that have the coupon, also cancelled ones. Names, but never phones. */
export function UsesTable({ id, file }: { id: number; file: string }) {
  const t = useTranslations("dashboard.coupons.report");
  const tOrders = useTranslations("dashboard.orders");
  const { lang, money } = useLocale();
  const path = usePathname();
  const search = useSearchParams();
  const page = pageOf(search, "uses");
  const api = useApi();
  const params = { path: { id } };
  const uses = api.useQuery(
    "get",
    "/api/v1/admin/coupons/{id}/uses",
    { params: { ...params, query: { page, pageSize: PAGE_SIZE } } },
    { placeholderData: keepPreviousData },
  );
  const save = api.useMutation("post", "/api/v1/admin/coupons/{id}/uses/export");

  const columns: Column<Use>[] = [
    {
      id: "order",
      header: t("columns.order"),
      cell: ({ orderId, orderNumber }) => <OrderLink id={orderId} number={orderNumber} />,
    },
    {
      id: "customer",
      header: t("columns.customer"),
      cell: ({ customerName }) =>
        customerName === null ? (
          <span className="text-ink-muted">{tOrders("deletedCustomer")}</span>
        ) : (
          <bdi>{customerName}</bdi>
        ),
    },
    {
      id: "placedAt",
      header: t("columns.placedAt"),
      cell: ({ placedAt }) => (
        <time dateTime={placedAt} className="whitespace-nowrap">
          {formatShortDate(placedAt, lang)} {formatTime(placedAt, lang)}
        </time>
      ),
    },
    {
      id: "code",
      header: t("columns.code"),
      cell: ({ code }) => (
        <bdi dir="ltr" className="whitespace-nowrap">
          {code}
        </bdi>
      ),
    },
    {
      id: "discount",
      header: t("columns.discount"),
      cell: ({ discount, shippingDiscount }) => (
        <div className="grid gap-0.5 whitespace-nowrap">
          <span className="tabular-nums">{money(discount + shippingDiscount)}</span>
          {shippingDiscount > 0 && (
            <span className="text-caption text-ink-muted">{t("freeShipping")}</span>
          )}
        </div>
      ),
    },
    {
      id: "status",
      header: t("columns.status"),
      cell: ({ orderStatus }) => <OrderStatus status={orderStatus} />,
    },
  ];

  return (
    <ReportSection
      title={t("orders")}
      file={`${file}-uses`}
      onExport={() => save.mutateAsync({ params, parseAs: "text" })}
    >
      <DataTable<Use>
        caption={t("orders")}
        columns={columns}
        rows={uses.data?.items ?? []}
        rowKey={({ orderId }) => orderId}
        loading={!uses.data && !uses.isError}
        error={uses.isError}
        onRetry={() => void uses.refetch()}
        empty={t("ordersEmpty")}
        paging={
          uses.data && {
            page,
            pageSize: PAGE_SIZE,
            total: uses.data.total,
            href: (next) => pagePath(path, new URLSearchParams(search), "uses", next),
          }
        }
      />
    </ReportSection>
  );
}

export function OrderLink({ id, number }: { id: number; number: string }) {
  const { lang } = useLocale();
  return (
    <Link href={`/${lang}/orders/${id}`} className="font-semibold text-ink-heading hover:underline">
      <bdi dir="ltr" className="whitespace-nowrap">
        {number}
      </bdi>
    </Link>
  );
}
