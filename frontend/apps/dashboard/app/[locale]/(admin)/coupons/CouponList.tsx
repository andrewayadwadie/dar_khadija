"use client";

import { useApi } from "@dar-khadija/api-client";
import { Button, Chip, TextField } from "@dar-khadija/ui";
import { keepPreviousData } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { DataTable } from "@/components/DataTable";
import { PageHeader } from "@/components/PageHeader";
import { type CouponRow, useColumns } from "./columns";
import {
  type Filters,
  filtersPath,
  MAX_SEARCH,
  readFilters,
  statuses,
  withStatus,
} from "./filters";

const PAGE_SIZE = 24;
/** How long she can pause while typing before the list follows. */
const SEARCH_DELAY = 400;

/** The coupons, the newest first. Archived ones show only under their own status. */
export function CouponList() {
  const t = useTranslations("dashboard.coupons");
  const path = usePathname();
  const router = useRouter();
  const filters = readFilters(useSearchParams());
  const list = useApi().useQuery(
    "get",
    "/api/v1/admin/coupons",
    { params: { query: { ...filters, pageSize: PAGE_SIZE } } },
    { placeholderData: keepPreviousData },
  );
  const columns = useColumns();
  const isFiltered = filters.q !== undefined || filters.status !== undefined;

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
      <SearchBar filters={filters} />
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
    </>
  );
}

/** The list follows a moment after she stops typing, or at once on Enter. */
function SearchBar({ filters }: { filters: Filters }) {
  const t = useTranslations("dashboard.coupons");
  const router = useRouter();
  const path = usePathname();
  const [search, setSearch] = useState({ for: filters.q, text: filters.q ?? "" });
  // A new address, also after "back", shows its own search.
  const text = search.for === filters.q ? search.text : (filters.q ?? "");
  const go = () => {
    const q = text.trim() || undefined;
    if (q !== filters.q)
      router.replace(filtersPath(path, { ...filters, q, page: 1 }), { scroll: false });
  };

  useEffect(() => {
    const timer = setTimeout(go, SEARCH_DELAY);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only typing starts a new search
  }, [text]);

  return (
    <div role="search" aria-label={t("filters")} className="w-full sm:max-w-96">
      <TextField
        type="search"
        aria-label={t("search")}
        placeholder={t("searchPlaceholder")}
        iconStart="search"
        maxLength={MAX_SEARCH}
        value={text}
        onChange={(event) => setSearch({ for: filters.q, text: event.currentTarget.value })}
        onKeyDown={(event) => {
          if (event.key === "Enter") go();
        }}
      />
    </div>
  );
}
