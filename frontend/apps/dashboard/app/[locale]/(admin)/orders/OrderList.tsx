"use client";

import { useApi } from "@dar-khadija/api-client";
import { Chip, Select, TextField, useLocale } from "@dar-khadija/ui";
import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useId, useState } from "react";
import { DataTable } from "@/components/DataTable";
import { PageHeader } from "@/components/PageHeader";
import { useColumns } from "./columns";
import { ExportButton } from "./ExportButton";
import { type Filters, filtersPath, MAX_SEARCH, readFilters, statuses } from "./filters";
import { useOrderCounts } from "./use-order-counts";
import { OrdersNotice, ordersCountsOptions } from "./NewOrders";

const PAGE_SIZE = 24;
const SEARCH_DELAY = 400;

export function OrderList() {
  const t = useTranslations("dashboard.orders");
  const { lang, num } = useLocale();
  const api = useApi();
  const path = usePathname();
  const router = useRouter();
  const filters = readFilters(useSearchParams());
  const instance = useId();
  const [text, setText] = useState("");
  const [search, setSearch] = useState({ text: "", revision: 0 });
  const columns = useColumns();
  const counts = useOrderCounts(ordersCountsOptions);
  const governorates = api.useQuery("get", "/api/v1/admin/orders/governorates");

  function go(next: Partial<Filters>) {
    router.push(filtersPath(path, { ...filters, ...next, page: 1 }), { scroll: false });
  }

  function updateSearch() {
    const trimmed = text.trim();
    if (trimmed === search.text) return;
    setSearch({ text: trimmed, revision: search.revision + 1 });
    if (filters.page > 1)
      router.replace(filtersPath(path, { ...filters, page: 1 }), { scroll: false });
  }

  useEffect(() => {
    if (text.trim() === search.text) return;
    const timer = setTimeout(updateSearch, SEARCH_DELAY);
    return () => clearTimeout(timer);
  });

  const options = api.queryOptions("post", "/api/v1/admin/orders/search", {
    body: { ...filters, q: search.text || undefined, pageSize: PAGE_SIZE },
  });
  const list = useQuery({
    // The generated hook's default key includes the body, which can contain a name or a phone.
    queryKey: ["dashboard-orders", instance, filters, search.revision],
    queryFn: (context) => options.queryFn({ ...context, queryKey: options.queryKey }),
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  async function showNewOrders() {
    if (search.text || text || filtersPath(path, filters) !== path) {
      setText("");
      setSearch((current) => ({ text: "", revision: current.revision + 1 }));
      router.push(path, { scroll: false });
      return true;
    }

    return (await list.refetch()).isSuccess;
  }

  const shown = list.data;
  const byStatus = counts.data?.byStatus;
  const all = byStatus && Object.values(byStatus).reduce((sum, count) => sum + count, 0);
  const countLabel = (count: number | undefined) => (
    <span className="inline-block min-w-[5ch] tabular-nums">
      {count !== undefined && num(count)}
    </span>
  );

  return (
    <>
      <PageHeader title={t("title")} action={<ExportButton filters={filters} q={search.text} />} />
      <div role="group" aria-label={t("statusFilter")} className="flex flex-wrap gap-2">
        <Chip
          selected={!filters.status && !filters.late}
          onClick={() => go({ status: undefined, late: undefined })}
        >
          {t("all")} {countLabel(all)}
        </Chip>
        {statuses.map((status) => (
          <Chip
            key={status}
            selected={filters.status === status && !filters.late}
            onClick={() => go({ status, late: undefined })}
          >
            {t(`statuses.${status}`)} {countLabel(byStatus?.[status] ?? (byStatus ? 0 : undefined))}
          </Chip>
        ))}
        <Chip
          selected={!!filters.late}
          onClick={() => go({ status: undefined, late: filters.late ? undefined : true })}
        >
          {t("late")} {countLabel(counts.data?.late)}
        </Chip>
      </div>
      <div
        role="search"
        aria-label={t("filters")}
        className="grid items-end gap-3 sm:grid-cols-2 xl:grid-cols-4"
      >
        <TextField
          type="search"
          aria-label={t("search")}
          placeholder={t("search")}
          iconStart="search"
          maxLength={MAX_SEARCH}
          value={text}
          onChange={(event) => setText(event.currentTarget.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") updateSearch();
          }}
        />
        <TextField
          type="date"
          label={t("from")}
          value={filters.from ?? ""}
          onChange={({ currentTarget: { value } }) => go({ from: value || undefined })}
        />
        <TextField
          type="date"
          label={t("to")}
          value={filters.to ?? ""}
          onChange={({ currentTarget: { value } }) => go({ to: value || undefined })}
        />
        <Select
          label={t("governorate")}
          value={filters.governorateId ?? ""}
          onChange={({ currentTarget: { value } }) =>
            go({ governorateId: Number(value) || undefined })
          }
          options={[
            { value: "", label: t("allGovernorates") },
            ...(governorates.data ?? []).map(({ id, nameAr, nameEn }) => ({
              value: String(id),
              label: lang === "ar" ? nameAr : nameEn,
            })),
          ]}
        />
      </div>
      {/* Room for the notice, so that the list stays where it is when one comes. */}
      <div className="-my-3 min-h-15">
        {counts.data && (
          <OrdersNotice newestId={counts.data.newestId ?? 0} onRefresh={showNewOrders} />
        )}
      </div>
      <DataTable
        caption={t("title")}
        columns={columns}
        rows={shown?.items ?? []}
        rowKey={({ id }) => id}
        empty={t("empty")}
        loading={list.isPending}
        error={list.isError && !shown}
        onRetry={() => void list.refetch()}
        paging={
          shown && {
            page: shown.page,
            pageSize: shown.pageSize,
            total: shown.total,
            href: (page) => filtersPath(path, { ...filters, page }),
          }
        }
      />
    </>
  );
}
