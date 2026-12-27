"use client";

import { type components, useApi } from "@dar-khadija/api-client";
import { Badge, Button, Price, Skeleton, useLocale } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { Card } from "@/components/Card";
import { ProductCover } from "@/components/catalog/ProductCover";
import { type Column, DataTable } from "@/components/DataTable";
import { usePeriod } from "@/components/PeriodPicker";
import { periodPath } from "@/lib/period";
import { LoadError } from "@/components/PageGuard";
import { useProductName } from "../catalog/products/products";
import { useOverviewSales, useOverviewTop } from "./queries";

type Product = components["schemas"]["TopProduct"];
type Coupon = components["schemas"]["TopCoupon"];

const SEARCHES = 5;

/** What sold best in the period, and what shoppers looked for in the same days. */
export function TopLists() {
  return (
    <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
      <div className="grid grid-cols-1 gap-6">
        <TopProducts />
        <TopCoupons />
      </div>
      <TopSearches />
    </div>
  );
}

const useTopState = () => {
  const { data, isLoadingError, refetch } = useOverviewTop();
  return {
    data,
    state: {
      loading: !data && !isLoadingError,
      error: isLoadingError,
      onRetry: () => void refetch(),
    },
  };
};

function ReportLink({ tab }: { tab: "products" | "coupons" }) {
  const { lang } = useLocale();
  const period = usePeriod();
  const t = useTranslations("dashboard.overview");
  return (
    <Button variant="link" href={periodPath(`/${lang}/reports/${tab}`, period)}>
      {t(`${tab}.report`)}
    </Button>
  );
}

function TopProducts() {
  const t = useTranslations("dashboard");
  const { num } = useLocale();
  const productName = useProductName();
  const { data, state } = useTopState();

  const columns: Column<Product>[] = [
    {
      id: "product",
      header: t("overview.products.product"),
      cell: (product) => (
        <div className="flex items-center gap-3">
          <span className="max-sm:hidden">
            <ProductCover cover={product.cover} size="sm" />
          </span>
          <span className="grid min-w-24 justify-items-start gap-1">
            <bdi className="font-semibold wrap-anywhere text-ink-heading">
              {productName(product)}
            </bdi>
            {product.isDeleted && <Badge>{t("reviews.deletedProduct")}</Badge>}
            <UnderName label={t("overview.products.pieces")}>{num(product.pieces)}</UnderName>
          </span>
        </div>
      ),
    },
    {
      id: "pieces",
      header: t("overview.products.pieces"),
      className: "max-sm:hidden",
      cell: ({ pieces }) => <span className="tabular-nums">{num(pieces)}</span>,
    },
    {
      id: "revenue",
      header: t("overview.products.revenue"),
      cell: ({ revenue }) => <Price amount={revenue} size="sm" className="whitespace-nowrap" />,
    },
  ];

  return (
    <Card title={t("overview.products.title")} action={<ReportLink tab="products" />}>
      <DataTable
        {...state}
        caption={t("overview.products.title")}
        columns={columns}
        rows={data?.products ?? []}
        rowKey={({ id }) => id}
        empty={t("overview.products.empty")}
      />
    </Card>
  );
}

function TopCoupons() {
  const t = useTranslations("dashboard.overview.coupons");
  const { num } = useLocale();
  const { data, state } = useTopState();

  const columns: Column<Coupon>[] = [
    {
      id: "coupon",
      header: t("coupon"),
      cell: ({ code, isBatch, orders }) => (
        <span className="grid justify-items-start gap-1">
          <span className="font-semibold text-ink-heading">
            {/* A batch goes by what its codes begin with. */}
            {isBatch ? t.rich("batch", { code: () => <Code>{code}</Code> }) : <Code>{code}</Code>}
          </span>
          <UnderName label={t("orders")}>{num(orders)}</UnderName>
        </span>
      ),
    },
    {
      id: "orders",
      header: t("orders"),
      className: "max-sm:hidden",
      cell: ({ orders }) => <span className="tabular-nums">{num(orders)}</span>,
    },
    {
      id: "discount",
      header: t("discount"),
      className: "max-sm:hidden",
      cell: ({ discountTotal }) => (
        <Price amount={discountTotal} size="sm" className="whitespace-nowrap" />
      ),
    },
    {
      id: "revenue",
      header: t("revenue"),
      cell: ({ revenue }) => <Price amount={revenue} size="sm" className="whitespace-nowrap" />,
    },
  ];

  return (
    <Card title={t("title")} action={<ReportLink tab="coupons" />}>
      <DataTable
        {...state}
        caption={t("title")}
        columns={columns}
        rows={data?.coupons ?? []}
        rowKey={({ id }) => id}
        empty={t("empty")}
      />
    </Card>
  );
}

/** A phone has room for the name and the revenue only. Another column would push the revenue beyond the edge. */
const UnderName = ({ label, children }: { label: string; children: ReactNode }) => (
  <span className="text-body-sm text-ink-muted tabular-nums sm:hidden">
    {label}: {children}
  </span>
);

const Code = ({ children }: { children: ReactNode }) => (
  <bdi dir="ltr" className="whitespace-nowrap">
    {children}
  </bdi>
);

/** The report of 008 takes days, and which ones the period means is up to the API. */
function TopSearches() {
  const t = useTranslations("dashboard");
  const { lang, num } = useLocale();
  const top = useOverviewTop();
  const sales = useOverviewSales();
  const range = sales.data?.range ?? top.data?.range;
  const report = useApi().useQuery(
    "get",
    "/api/v1/admin/insights/search",
    { params: { query: range ?? {} } },
    { enabled: range !== undefined },
  );
  const isWithoutDays = !range && sales.isLoadingError && top.isLoadingError;
  const searches = report.data?.top.slice(0, SEARCHES);

  return (
    <Card
      title={t("insights.report.top")}
      action={
        <Button href={`/${lang}/insights/search`} variant="link">
          {t("overview.searches.report")}
        </Button>
      }
    >
      {isWithoutDays || report.isLoadingError ? (
        <LoadError onRetry={() => void (isWithoutDays ? top : report).refetch()} />
      ) : !searches ? (
        <Skeleton className="h-55 rounded-md!" />
      ) : searches.length === 0 ? (
        <p className="text-body text-ink-muted">{t("insights.report.topEmpty")}</p>
      ) : (
        <ol className="divide-y divide-line">
          {searches.map(({ query, count, averageResults }) => (
            <li
              key={query}
              className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-3 first:pt-0 last:pb-0"
            >
              <span className="flex flex-wrap items-center gap-2">
                <bdi className="font-semibold wrap-anywhere text-ink-heading">{query}</bdi>
                {averageResults === 0 && (
                  <Badge tone="warning">{t("overview.searches.noResults")}</Badge>
                )}
              </span>
              <span className="text-body-sm text-ink-muted tabular-nums">
                {t("overview.searches.count", { count, shown: num(count) })}
              </span>
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}
