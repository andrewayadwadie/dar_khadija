"use client";

import { useApi } from "@dar-khadija/api-client";
import { Button, Skeleton, useLocale } from "@dar-khadija/ui";
import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef } from "react";
import { Card } from "@/components/Card";
import { DashboardSearch } from "@/components/DashboardSearch";
import { DataTable, type Column, type Paging } from "@/components/DataTable";
import { PageHeader } from "@/components/PageHeader";
import { pageNumber } from "@/lib/page-number";
import { useSearchText } from "@/lib/search-text";
import { useSettled } from "@/lib/use-settled";
import { type Product, useProductName } from "../catalog/products/products";
import { useContactColumns } from "../customers/columns";
import { useColumns as useOrderColumns } from "../orders/columns";

const preview = 5;
const pageSize = 24;
type Group = "orders" | "products";

export function SearchResults() {
  const t = useTranslations("dashboard.find");
  const { text, key } = useSearchText();
  const group = useSearchParams().get("group");
  return (
    <>
      <PageHeader title={t("title")} />
      <div className="lg:hidden">
        <DashboardSearch />
      </div>
      {text ? (
        <Matches key={`${key} ${group}`} />
      ) : (
        <p className="text-body text-ink-muted">{t("prompt")}</p>
      )}
    </>
  );
}

/** One search, or all orders or products that it found. */
function Matches() {
  const t = useTranslations("dashboard.find");
  const tCommon = useTranslations("dashboard.common");
  const { lang, num } = useLocale();
  const { text, key } = useSearchText();
  const params = useSearchParams();
  const group = params.get("group");
  const all = group === "products" || group === "orders" ? group : null;
  const page = all ? pageNumber(params) : 1;
  const body = { q: text, page, pageSize: all ? pageSize : preview };
  const api = useApi();
  const orderColumns = useOrderColumns().filter(({ id }) =>
    ["number", "customer", "status"].includes(id),
  );
  const contacts = useContactColumns();
  const productsColumns = useProductColumns();

  // The generated options include the body in their default key. Give the cache only the
  // submission id and paging, and supply the body directly to the generated request function.
  const orders = api.queryOptions("post", "/api/v1/admin/orders/search", { body });
  const customers = api.queryOptions("post", "/api/v1/admin/customers/search", {
    body: { q: text },
  });
  const products = api.queryOptions("post", "/api/v1/admin/products/search", { body });
  const orderList = useQuery({
    queryKey: ["dashboard-search", key, "orders", page, body.pageSize],
    queryFn: (context) => orders.queryFn({ ...context, queryKey: orders.queryKey }),
    enabled: !all || all === "orders",
    gcTime: 0,
  });
  const people = useQuery({
    queryKey: ["dashboard-search", key, "customers"],
    queryFn: (context) => customers.queryFn({ ...context, queryKey: customers.queryKey }),
    enabled: !all,
    gcTime: 0,
  });
  const productList = useQuery({
    queryKey: ["dashboard-search", key, "products", page, body.pageSize],
    queryFn: (context) => products.queryFn({ ...context, queryKey: products.queryKey }),
    enabled: !all || all === "products",
    gcTime: 0,
  });
  // Together, or each group would push away those below it.
  const isSettled = useSettled(orderList, people, productList);
  // What she pressed is gone, or is the search field. She reads on where the results begin.
  const summary = useRef<HTMLParagraphElement>(null);
  useEffect(() => summary.current?.focus(), [page]);

  const path = `/${lang}/search`;
  const href = (name: Group, n = 1) => `${path}?group=${name}${n > 1 ? "&page=" + n : ""}`;
  const count = (total?: number) => (total === undefined ? "—" : num(total));
  const link = (name: Group, total?: number) =>
    !all && total && total > preview ? (
      <Button variant="link" href={href(name)}>
        {t(name === "orders" ? "allOrders" : "allProducts")}
      </Button>
    ) : undefined;
  const paging = (name: Group, total?: number): Paging | undefined =>
    all && total !== undefined ? { page, pageSize, total, href: (n) => href(name, n) } : undefined;
  const none =
    !all &&
    orderList.data?.total === 0 &&
    productList.data?.total === 0 &&
    people.data?.length === 0;
  const isolated = () => <bdi className="wrap-anywhere">{text}</bdi>;
  const orderTitle = t("orders", { n: count(orderList.data?.total) });
  const productTitle = t("products", { n: count(productList.data?.total) });
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p
          ref={summary}
          role="status"
          tabIndex={-1}
          className="rounded-xs text-body text-ink-muted outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
        >
          {t.rich(none ? "none" : "results", { text: isolated })}
        </p>
        {all && (
          <Button href={path} variant="link">
            {t("back")}
          </Button>
        )}
      </div>
      {!isSettled && (
        <div role="status" aria-label={tCommon("loading")}>
          <Skeleton className="h-72 rounded-lg!" />
        </div>
      )}
      {isSettled && !none && (
        <>
          {(!all || all === "orders") && (
            <Card title={orderTitle} action={link("orders", orderList.data?.total)}>
              <DataTable
                caption={orderTitle}
                columns={orderColumns}
                rows={orderList.data?.items ?? []}
                rowKey={(row) => row.id}
                empty={t("noOrders")}
                loading={orderList.isPending}
                error={orderList.isLoadingError}
                onRetry={() => void orderList.refetch()}
                paging={paging("orders", orderList.data?.total)}
                cards
              />
            </Card>
          )}
          {!all && (
            <Card title={t("customers")}>
              <DataTable
                caption={t("customers")}
                columns={contacts}
                rows={people.data?.slice(0, preview) ?? []}
                rowKey={(row) => row.id}
                empty={t("noCustomers")}
                loading={people.isPending}
                error={people.isLoadingError}
                onRetry={() => void people.refetch()}
                cards
              />
              {people.data && people.data.length > preview && (
                <p className="text-body-sm text-ink-muted">{t("more")}</p>
              )}
            </Card>
          )}
          {(!all || all === "products") && (
            <Card title={productTitle} action={link("products", productList.data?.total)}>
              <DataTable
                caption={productTitle}
                columns={productsColumns}
                rows={productList.data?.items ?? []}
                rowKey={(row) => row.id}
                empty={t("noProducts")}
                loading={productList.isPending}
                error={productList.isLoadingError}
                onRetry={() => void productList.refetch()}
                paging={paging("products", productList.data?.total)}
                cards
              />
            </Card>
          )}
        </>
      )}
    </>
  );
}

function useProductColumns(): Column<Product>[] {
  const { lang } = useLocale();
  const name = useProductName();
  const t = useTranslations("dashboard.catalog.products");
  return [
    {
      id: "name",
      header: t("columns.name"),
      cell: (product) => (
        <Link
          href={`/${lang}/catalog/products/${product.id}/edit`}
          className="font-semibold wrap-anywhere text-ink-heading hover:underline"
        >
          <bdi>{name(product)}</bdi>
        </Link>
      ),
    },
    {
      id: "status",
      header: t("columns.status"),
      cell: (product) => t(`statuses.${product.status}`),
    },
  ];
}
