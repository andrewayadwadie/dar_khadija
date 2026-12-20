"use client";

import { type components, useApi } from "@dar-khadija/api-client";
import { formatShortDate, formatTime } from "@dar-khadija/i18n";
import { Badge, Button, cx, Skeleton, useLocale } from "@dar-khadija/ui";
import { keepPreviousData, useQueries } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { usePathname, useSearchParams } from "next/navigation";
import Link from "next/link";
import { Card } from "@/components/Card";
import { type Column, DataTable } from "@/components/DataTable";
import { type AdjustTarget, StockAdjustDialog } from "@/components/catalog/StockAdjustDialog";
import { ReasonBadge, StockBadge, useVariantName } from "@/components/catalog/StockBits";
import { LoadError } from "@/components/PageGuard";
import { PageHeader } from "@/components/PageHeader";
import { useDialogState } from "@/lib/use-dialog-state";
import { errorCode } from "@/lib/use-error-text";
import { useReadOnly } from "@/lib/write-access";
import { useProductName } from "../../../products/products";

type Movement = components["schemas"]["StockMovementView"];
type Lookup = components["schemas"]["LookupView"];
type Variant = components["schemas"]["ProductVariantView"];

const PAGE_SIZE = 24;

/** One product's variants with their stock, and the ledger of the variant she picks (FR-009). */
export function ProductStock({ productId }: { productId: number }) {
  const t = useTranslations("dashboard.catalog.stock");
  const tList = useTranslations("dashboard.catalog.products");
  const { num, lang } = useLocale();
  const api = useApi();
  const readOnly = useReadOnly();
  const path = usePathname();
  const search = useSearchParams();
  const productName = useProductName();
  const variantName = useVariantName();
  const dialog = useDialogState<AdjustTarget>();

  const product = api.useQuery("get", "/api/v1/admin/products/{id}", {
    params: { path: { id: productId } },
  });
  const [colors, sizes] = useQueries({
    queries: (["colors", "sizes"] as const).map((kind) =>
      api.queryOptions("get", "/api/v1/admin/lookups/{kind}", { params: { path: { kind } } }),
    ),
  });
  const threshold = api.useQuery("get", "/api/v1/settings/public").data?.lowStockThreshold ?? 0;

  const variants = product.data?.variants ?? [];
  const asked = Number(search.get("variant"));
  const chosen =
    variants.find(({ id }) => id === asked) ??
    variants.find(({ isActive }) => isActive) ??
    variants[0];
  const page = Math.max(1, Number(search.get("page")) || 1);

  const history = api.useQuery(
    "get",
    "/api/v1/admin/variants/{id}/stock-history",
    { params: { path: { id: chosen?.id ?? 0 }, query: { page, pageSize: PAGE_SIZE } } },
    { enabled: chosen !== undefined, placeholderData: keepPreviousData },
  );

  if (product.isError && errorCode(product.error) === "PRODUCT_NOT_FOUND") {
    return (
      <div className="grid gap-4">
        <PageHeader title={t("notFound")} />
        <Button variant="outline" href={`/${lang}/catalog/products`} className="justify-self-start">
          {t("back")}
        </Button>
      </div>
    );
  }
  if (product.isError || colors?.isError || sizes?.isError) {
    return (
      <LoadError
        onRetry={() => {
          void product.refetch();
          void colors?.refetch();
          void sizes?.refetch();
        }}
      />
    );
  }
  if (!product.data || !colors?.data || !sizes?.data) {
    return (
      <div role="status" aria-label={t("loading")} className="grid gap-6">
        <Skeleton className="h-24 rounded-lg!" />
        <Skeleton className="h-32 rounded-lg!" />
        <Skeleton className="h-80 rounded-lg!" />
      </div>
    );
  }

  const name = productName(product.data);
  const colorById = new Map(colors.data.map((each: Lookup) => [each.id, each]));
  const sizeById = new Map(sizes.data.map((each: Lookup) => [each.id, each]));
  const labelOf = (variant: Variant) => {
    const color = variant.colorId === null ? undefined : colorById.get(variant.colorId);
    const size = variant.sizeId === null ? undefined : sizeById.get(variant.sizeId);
    return variantName({
      colorNameAr: color?.nameAr,
      colorNameEn: color?.nameEn,
      sizeCode: size ? (size.code ?? (lang === "ar" ? size.nameAr : size.nameEn)) : null,
    });
  };
  const total = variants.reduce((sum, { stockQuantity }) => sum + stockQuantity, 0);
  const hrefFor = (variantId: number, at = 1) =>
    `${path}?variant=${variantId}${at > 1 ? `&page=${at}` : ""}`;
  const targetOf = (variant: Variant): AdjustTarget => ({
    variantId: variant.id,
    label: labelOf(variant),
    sku: variant.sku,
    stockQuantity: variant.stockQuantity,
  });

  const columns: Column<Movement>[] = [
    {
      id: "date",
      header: t("columns.date"),
      cell: ({ createdAt }) => (
        <time dateTime={createdAt} className="grid whitespace-nowrap">
          <span className="text-label text-ink">{formatShortDate(createdAt, lang)}</span>
          <span className="text-caption text-ink-muted">{formatTime(createdAt, lang)}</span>
        </time>
      ),
    },
    {
      id: "change",
      header: t("columns.change"),
      cell: ({ change }) => (
        <span
          dir="ltr"
          className={cx("font-semibold tabular-nums", change > 0 ? "text-success" : "text-danger")}
        >
          {change > 0 ? `+${num(change)}` : `−${num(-change)}`}
        </span>
      ),
    },
    {
      id: "after",
      header: t("columns.after"),
      cell: ({ quantityAfter }) => <span className="tabular-nums">{num(quantityAfter)}</span>,
    },
    {
      id: "reason",
      header: t("columns.reason"),
      cell: ({ reason }) => <ReasonBadge reason={reason} />,
    },
    {
      id: "by",
      header: t("columns.by"),
      cell: ({ adminName, orderId }) =>
        adminName ??
        (orderId !== null ? t("automatic") : <span className="text-ink-muted">—</span>),
    },
    {
      id: "note",
      header: t("columns.note"),
      cell: ({ note, orderId }) => (
        <span className="grid gap-0.5">
          {orderId !== null && (
            <span className="text-caption text-ink-muted">
              {t("order")} <bdi dir="ltr">#{orderId}</bdi>
            </span>
          )}
          {note ?? (orderId === null && <span className="text-ink-muted">—</span>)}
        </span>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        title={t("title")}
        lead={t("lead")}
        breadcrumbs={[
          { label: tList("title"), href: `/${lang}/catalog/products` },
          { label: name, href: `/${lang}/catalog/products/${productId}/edit` },
          { label: t("title") },
        ]}
        action={
          !readOnly &&
          chosen && (
            <Button iconStart="plus" onClick={() => dialog.show(targetOf(chosen))}>
              {t("adjustButton")}
            </Button>
          )
        }
      />

      <Card
        title={name}
        lead={t("total", {
          pieces: total,
          shown: num(total),
          variants: variants.length,
          count: num(variants.length),
        })}
      >
        <ul aria-label={t("variantsLabel")} className="flex flex-wrap gap-2">
          {variants.map((variant) => {
            const selected = variant.id === chosen?.id;
            return (
              <li key={variant.id}>
                <Link
                  href={hrefFor(variant.id)}
                  scroll={false}
                  aria-current={selected ? "true" : undefined}
                  className={cx(
                    "grid min-w-32 gap-1 rounded-md border-[1.5px] px-4 py-3 text-start transition-colors hover:bg-surface-sunken",
                    selected ? "border-selected bg-selected" : "border-line",
                  )}
                >
                  <span className="text-label font-semibold text-ink">{labelOf(variant)}</span>
                  <StockBadge quantity={variant.stockQuantity} threshold={threshold} />
                  {variant.sku && (
                    <span
                      dir="ltr"
                      className={cx(
                        "text-start font-mono text-caption",
                        // Muted ink is too faint on the selected tint.
                        selected ? "text-ink" : "text-ink-muted",
                      )}
                    >
                      {variant.sku}
                    </span>
                  )}
                  {!variant.isActive && <Badge tone="neutral">{t("retired")}</Badge>}
                </Link>
              </li>
            );
          })}
        </ul>
      </Card>

      {chosen && (
        <section aria-labelledby="stock-history" className="grid gap-3">
          <h2 id="stock-history" className="font-display text-heading-3 text-ink-heading">
            {t("historyOf", { label: labelOf(chosen) })}
          </h2>
          <DataTable<Movement>
            caption={t("historyOf", { label: labelOf(chosen) })}
            columns={columns}
            rows={history.data?.items ?? []}
            rowKey={({ id }) => id}
            loading={!history.data && !history.isError}
            error={history.isError}
            onRetry={() => void history.refetch()}
            empty={t("empty")}
            paging={
              history.data && {
                page,
                pageSize: PAGE_SIZE,
                total: history.data.total,
                href: (at) => hrefFor(chosen.id, at),
              }
            }
          />
        </section>
      )}

      <StockAdjustDialog
        key={dialog.visit}
        open={dialog.open}
        onClose={dialog.close}
        target={dialog.subject}
      />
    </>
  );
}
