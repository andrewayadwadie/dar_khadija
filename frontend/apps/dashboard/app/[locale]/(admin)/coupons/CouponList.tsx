"use client";

import { useApi } from "@dar-khadija/api-client";
import { Button, Chip, Select, TextField } from "@dar-khadija/ui";
import { keepPreviousData } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { DataTable } from "@/components/DataTable";
import { PageHeader } from "@/components/PageHeader";
import { useDialogState } from "@/lib/use-dialog-state";
import { useColumns } from "./columns";
import { type CouponRow, COUPONS } from "./coupons";
import { DeleteDialog } from "./DeleteDialog";
import {
  type Filters,
  filtersPath,
  MAX_SEARCH,
  readFilters,
  sorts,
  statuses,
  types,
  withStatus,
} from "./filters";

const PAGE_SIZE = 24;
/** How long she can pause while typing before the list follows. */
const SEARCH_DELAY = 400;

/** The coupons, the newest first unless she sorts them. Archived ones show only under their own status. */
export function CouponList() {
  const t = useTranslations("dashboard.coupons");
  const path = usePathname();
  const router = useRouter();
  const filters = readFilters(useSearchParams());
  const list = useApi().useQuery(
    "get",
    COUPONS,
    { params: { query: { ...filters, pageSize: PAGE_SIZE } } },
    { placeholderData: keepPreviousData },
  );
  const removal = useDialogState<CouponRow>();
  const columns = useColumns({ onDelete: removal.show });
  const isFiltered = Boolean(filters.q || filters.status || filters.type);

  return (
    <>
      <PageHeader
        title={t("title")}
        lead={t("lead")}
        action={
          <Button href={`${path}/new`} iconStart="plus">
            {t("new")}
          </Button>
        }
      />
      <div role="group" aria-label={t("chipsLabel")} className="flex flex-wrap gap-2">
        {[undefined, ...statuses].map((status) => (
          <Chip
            key={status ?? "all"}
            selected={filters.status === status}
            onClick={() => router.push(filtersPath(path, withStatus(filters, status)))}
          >
            {status ? t(`statuses.${status}`) : t("all")}
          </Chip>
        ))}
      </div>
      <FilterBar filters={filters} />
      <DataTable<CouponRow>
        caption={t("title")}
        columns={columns}
        rows={list.data?.items ?? []}
        rowKey={({ id }) => id}
        loading={!list.data && !list.isError}
        error={list.isError}
        onRetry={() => void list.refetch()}
        empty={t(isFiltered ? "empty" : "emptyFirst")}
        paging={
          list.data && {
            page: filters.page,
            pageSize: PAGE_SIZE,
            total: list.data.total,
            href: (page) => filtersPath(path, { ...filters, page }),
          }
        }
      />
      {removal.subject && (
        <DeleteDialog key={removal.visit} coupon={removal.subject} dialog={removal} />
      )}
    </>
  );
}

/** A choice applies at once; the search follows a moment after she stops typing, or on Enter. */
function FilterBar({ filters }: { filters: Filters }) {
  const t = useTranslations("dashboard.coupons");
  const router = useRouter();
  const path = usePathname();
  const [typed, setTyped] = useState({ for: filters.q, text: filters.q ?? "" });
  // A new address, also after "back", shows its own search.
  const text = typed.for === filters.q ? typed.text : (filters.q ?? "");
  const go = (next: Partial<Filters>) =>
    router.replace(filtersPath(path, { ...filters, ...next, page: 1 }), { scroll: false });
  const search = () => {
    const q = text.trim() || undefined;
    if (q !== filters.q) go({ q });
  };

  useEffect(() => {
    const timer = setTimeout(search, SEARCH_DELAY);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only typing starts a new search
  }, [text]);

  return (
    <div
      role="search"
      aria-label={t("filters")}
      className="grid gap-3 sm:grid-cols-2 xl:grid-cols-[minmax(0,2fr)_repeat(2,minmax(0,1fr))]"
    >
      <TextField
        type="search"
        aria-label={t("search")}
        placeholder={t("searchPlaceholder")}
        iconStart="search"
        maxLength={MAX_SEARCH}
        value={text}
        onChange={(event) => setTyped({ for: filters.q, text: event.currentTarget.value })}
        onKeyDown={(event) => {
          if (event.key === "Enter") search();
        }}
        className="sm:col-span-2 xl:col-span-1"
      />
      <Select
        aria-label={t("typeFilter")}
        value={filters.type ?? ""}
        onChange={(event) => go({ type: types.find((type) => type === event.currentTarget.value) })}
        options={[
          { value: "", label: t("allTypes") },
          ...types.map((type) => ({ value: type, label: t(`types.${type}`) })),
        ]}
      />
      <Select
        aria-label={t("sort")}
        value={filters.sort ?? "Newest"}
        onChange={(event) => go({ sort: sorts.find((sort) => sort === event.currentTarget.value) })}
        options={sorts.map((sort) => ({ value: sort, label: t(`sorts.${sort}`) }))}
      />
    </div>
  );
}
