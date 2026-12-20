"use client";

import { type components, useApi } from "@dar-khadija/api-client";
import { Badge, Button, useLocale } from "@dar-khadija/ui";
import { keepPreviousData } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { type Column, DataTable } from "@/components/DataTable";
import { type AdjustTarget, StockAdjustDialog } from "@/components/catalog/StockAdjustDialog";
import { StockBadge, useVariantName } from "@/components/catalog/StockBits";
import { PageHeader } from "@/components/PageHeader";
import { useDialogState } from "@/lib/use-dialog-state";
import { useReadOnly } from "@/lib/write-access";

type Item = components["schemas"]["LowStockItem"];

const PAGE_SIZE = 24;

/** The variants still offered with less stock than the shop's threshold, out of stock first (FR-010). */
export function LowStock() {
  const t = useTranslations("dashboard.catalog.lowStock");
  const tList = useTranslations("dashboard.catalog.products");
  const { num, lang } = useLocale();
  const api = useApi();
  const readOnly = useReadOnly();
  const path = usePathname();
  const page = Math.max(1, Number(useSearchParams().get("page")) || 1);
  const variantName = useVariantName();
  const dialog = useDialogState<AdjustTarget>();

  const list = api.useQuery(
    "get",
    "/api/v1/admin/stock/low",
    { params: { query: { page, pageSize: PAGE_SIZE } } },
    { placeholderData: keepPreviousData },
  );
  const threshold = api.useQuery("get", "/api/v1/settings/public").data?.lowStockThreshold;

  const productName = ({ productNameAr, productNameEn }: Item) =>
    (lang === "ar" ? (productNameAr ?? productNameEn) : (productNameEn ?? productNameAr)) ||
    tList("untitled");
  const targetOf = (item: Item): AdjustTarget => ({
    variantId: item.variantId,
    label: `${productName(item)} · ${variantName(item)}`,
    sku: item.sku,
    stockQuantity: item.stockQuantity,
  });

  const columns: Column<Item>[] = [
    {
      id: "product",
      header: t("columns.product"),
      cell: (item) => (
        <span className="flex flex-wrap items-center gap-2">
          <Link
            href={`/${lang}/catalog/products/${item.productId}/edit`}
            className="font-semibold text-ink-heading hover:underline"
          >
            {productName(item)}
          </Link>
          {item.productStatus !== "Active" && (
            <Badge tone="neutral">{tList(`statuses.${item.productStatus}`)}</Badge>
          )}
        </span>
      ),
    },
    { id: "variant", header: t("columns.variant"), cell: (item) => variantName(item) },
    {
      id: "sku",
      header: t("columns.sku"),
      cell: ({ sku }) =>
        sku ? (
          <span dir="ltr" className="font-mono text-caption">
            {sku}
          </span>
        ) : (
          <span className="text-ink-muted">—</span>
        ),
    },
    {
      id: "available",
      header: t("columns.available"),
      cell: ({ stockQuantity }) => (
        <StockBadge quantity={stockQuantity} threshold={threshold ?? stockQuantity + 1} />
      ),
    },
    {
      id: "actions",
      header: <span className="sr-only">{t("columns.actions")}</span>,
      cell: (item) => (
        <span className="flex justify-end gap-2">
          {!readOnly && (
            <Button size="sm" variant="outline" onClick={() => dialog.show(targetOf(item))}>
              {t("adjust")}
              <span className="sr-only"> {targetOf(item).label}</span>
            </Button>
          )}
          <Button
            size="sm"
            variant="ghost"
            href={`/${lang}/catalog/products/${item.productId}/stock?variant=${item.variantId}`}
          >
            {t("history")}
            <span className="sr-only"> {targetOf(item).label}</span>
          </Button>
        </span>
      ),
    },
  ];

  const total = list.data?.total;

  return (
    <>
      <PageHeader
        title={t("title")}
        // The lead and the count keep their places while they load, so the table does not move.
        lead={t("lead", { threshold: num(threshold ?? 5) })}
        leadPending={threshold === undefined}
        action={
          total !== undefined ? (
            <Badge tone={total ? "warning" : "success"}>
              {t("count", { count: total, shown: num(total) })}
            </Badge>
          ) : (
            <span className="invisible" aria-hidden>
              <Badge tone="warning">{t("count", { count: 10, shown: num(10) })}</Badge>
            </span>
          )
        }
      />
      <DataTable<Item>
        caption={t("title")}
        columns={columns}
        rows={list.data?.items ?? []}
        rowKey={({ variantId }) => variantId}
        loading={!list.data && !list.isError}
        error={list.isError}
        onRetry={() => void list.refetch()}
        empty={t("empty")}
        paging={
          list.data && {
            page,
            pageSize: PAGE_SIZE,
            total: list.data.total,
            href: (at) => (at > 1 ? `${path}?page=${at}` : path),
          }
        }
      />
      <StockAdjustDialog
        key={dialog.visit}
        open={dialog.open}
        onClose={dialog.close}
        target={dialog.subject}
      />
    </>
  );
}
