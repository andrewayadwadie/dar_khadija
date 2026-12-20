"use client";

import { useApi } from "@dar-khadija/api-client";
import { Button, Chip, Select, TextField, useLocale } from "@dar-khadija/ui";
import { keepPreviousData, useQueries, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { DataTable } from "@/components/DataTable";
import { PageHeader } from "@/components/PageHeader";
import { useReadOnly } from "@/lib/write-access";
import { type BulkAction, BulkBar, BulkResult, MoveDialog, type Outcome, useBulk } from "./BulkBar";
import {
  type Chip as ChipName,
  chipOf,
  chips,
  type Filters,
  filtersPath,
  listQuery,
  MAX_SEARCH,
  readFilters,
  sorts,
  withChip,
} from "./filters";
import { useColumns } from "./columns";
import { MAX_BULK, MAX_PAGE, type Product, useCategoryChoices, useProductName } from "./products";

const PAGE_SIZE = 24;
const PATH = "/api/v1/admin/products";
/** How long she can pause while typing before the list follows. */
const SEARCH_DELAY = 400;

export function ProductList() {
  const t = useTranslations("dashboard.catalog.products");
  const { num } = useLocale();
  const readOnly = useReadOnly();
  const path = usePathname();
  const filters = readFilters(useSearchParams());
  const api = useApi();
  const queryClient = useQueryClient();
  const nameOf = useProductName();
  const categories = useCategoryChoices();

  const list = api.useQuery(
    "get",
    PATH,
    { params: { query: { ...listQuery(filters), pageSize: PAGE_SIZE } } },
    { placeholderData: keepPreviousData },
  );
  const counts = useChipCounts(filters);
  const rows = list.data?.items;

  // Names are kept for every product seen, so the result can name products from other pages.
  const names = useRef(new Map<number, string>());
  useEffect(() => {
    for (const product of rows ?? []) names.current.set(product.id, nameOf(product));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the language does not change on a page
  }, [rows]);

  // A selection belongs to one set of filters; the pages within it share it.
  const scope = filtersPath("", { ...filters, page: 1 });
  const [selection, setSelection] = useState<{ scope: string; ids: number[] }>({ scope, ids: [] });
  const selected = selection.scope === scope ? selection.ids : [];
  const select = (ids: number[]) => setSelection({ scope, ids });

  const [outcome, setOutcome] = useState<Outcome>();
  const [moving, setMoving] = useState(false);
  const bulk = useBulk((done) => {
    setOutcome(done);
    setMoving(false);
    select([]);
  });
  const send = (ids: number[], action: BulkAction) =>
    void bulk.send({ ...action, ids }, new Map(names.current));

  const total = list.data?.total;
  async function selectMatching() {
    if (total === undefined) return;
    const pages = await Promise.all(
      Array.from({ length: Math.ceil(total / MAX_PAGE) }, (_, at) =>
        queryClient.fetchQuery(
          api.queryOptions("get", PATH, {
            params: { query: { ...listQuery(filters), page: at + 1, pageSize: MAX_PAGE } },
          }),
        ),
      ),
    );
    const all = pages.flatMap(({ items }) => items);
    for (const product of all) names.current.set(product.id, nameOf(product));
    select([...new Set(all.map(({ id }) => id))]);
  }

  const columns = useColumns({ onBulk: (product, body) => send([product.id], body) });
  const allCount = counts.all;

  return (
    <>
      <PageHeader
        title={t("title")}
        // Until the counts come, a lead of the same length holds its place (no layout shift).
        lead={t("lead", {
          count: allCount ?? 100,
          shown: num(allCount ?? 100),
          categories: categories?.length ?? 10,
          cats: num(categories?.length ?? 10),
        })}
        leadPending={allCount === undefined || !categories}
        action={
          !readOnly && (
            <Button href={`${path}/new`} iconStart="plus">
              {t("new")}
            </Button>
          )
        }
      />
      <StatusChips filters={filters} counts={counts} />
      <FilterBar filters={filters} categories={categories} />
      {outcome && <BulkResult outcome={outcome} onClose={() => setOutcome(undefined)} />}
      {!readOnly && selected.length > 0 && (
        <BulkBar
          count={selected.length}
          total={total !== undefined && total <= MAX_BULK ? total : undefined}
          onSelectMatching={() => void selectMatching()}
          onClear={() => select([])}
          onAction={(body) => send(selected, body)}
          onMove={() => setMoving(true)}
          pending={bulk.pending}
        />
      )}
      <DataTable<Product>
        caption={t("title")}
        columns={columns}
        rows={rows ?? []}
        rowKey={({ id }) => id}
        loading={!rows && !list.isError}
        error={list.isError}
        onRetry={() => void list.refetch()}
        empty={t("empty")}
        selection={
          readOnly
            ? undefined
            : {
                selected,
                onChange: (ids) => select(ids as number[]),
                rowLabel: nameOf,
              }
        }
        paging={
          list.data && {
            page: filters.page,
            pageSize: PAGE_SIZE,
            total: list.data.total,
            href: (page) => filtersPath(path, { ...filters, page }),
          }
        }
      />
      <MoveDialog
        open={moving}
        onClose={() => setMoving(false)}
        categories={categories}
        pending={bulk.pending}
        onMove={(categoryId) => send(selected, { action: "Move", categoryId })}
      />
    </>
  );
}

/** How many products each chip would show, with the other filters as they are. */
function useChipCounts(filters: Filters): Partial<Record<ChipName, number>> {
  const api = useApi();
  const answers = useQueries({
    queries: chips.map((chip) =>
      api.queryOptions("get", PATH, {
        params: { query: { ...listQuery(withChip(filters, chip)), pageSize: 1 } },
      }),
    ),
  });
  return Object.fromEntries(chips.map((chip, at) => [chip, answers[at]?.data?.total]));
}

function StatusChips({
  filters,
  counts,
}: {
  filters: Filters;
  counts: Partial<Record<ChipName, number>>;
}) {
  const t = useTranslations("dashboard.catalog.products");
  const { num } = useLocale();
  const router = useRouter();
  const path = usePathname();
  const chosen = chipOf(filters);

  return (
    <div role="group" aria-label={t("chipsLabel")} className="flex flex-wrap gap-2">
      {chips.map((chip) => {
        const count = counts[chip];
        return (
          <Chip
            key={chip}
            selected={chip === chosen}
            onClick={() => router.push(filtersPath(path, withChip(filters, chip)))}
            className="px-4"
          >
            {t(`chips.${chip}`)}{" "}
            {/* Three digits' room from the start, so the chips do not move when the counts come. */}
            <span className="inline-block min-w-[3ch] text-start tabular-nums">
              {count !== undefined && num(count)}
            </span>
          </Chip>
        );
      })}
    </div>
  );
}

/** Each choice applies at once; the search follows a moment after she stops typing. */
function FilterBar({
  filters,
  categories,
}: {
  filters: Filters;
  categories: ReturnType<typeof useCategoryChoices>;
}) {
  const t = useTranslations("dashboard.catalog.products");
  const router = useRouter();
  const path = usePathname();
  const [search, setSearch] = useState({ for: filters.q, text: filters.q ?? "" });
  // A new address, also after "back", shows its own search.
  const text = search.for === filters.q ? search.text : (filters.q ?? "");
  const go = (next: Partial<Filters>) =>
    router.replace(filtersPath(path, { ...filters, ...next, page: 1 }), { scroll: false });

  useEffect(() => {
    const q = text.trim() || undefined;
    if (q === filters.q) return;
    const timer = setTimeout(() => go({ q }), SEARCH_DELAY);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only typing starts a new search
  }, [text]);

  return (
    <div
      role="search"
      aria-label={t("filters")}
      className="grid gap-3 sm:grid-cols-2 xl:grid-cols-[minmax(0,2fr)_repeat(3,minmax(0,1fr))]"
    >
      <TextField
        type="search"
        aria-label={t("search")}
        placeholder={t("searchPlaceholder")}
        iconStart="search"
        maxLength={MAX_SEARCH}
        value={text}
        onChange={(event) => setSearch({ for: filters.q, text: event.currentTarget.value })}
        onKeyDown={(event) => {
          if (event.key === "Enter") go({ q: text.trim() || undefined });
        }}
        className="sm:col-span-2 xl:col-span-1"
      />
      <Select
        aria-label={t("category")}
        value={filters.categoryId ?? ""}
        onChange={(event) => go({ categoryId: Number(event.currentTarget.value) || undefined })}
        options={[
          { value: "", label: t("allCategories") },
          ...(categories ?? []).map(({ id, label }) => ({ value: String(id), label })),
        ]}
      />
      <Select
        aria-label={t("bestSeller")}
        value={filters.bestSeller === undefined ? "" : filters.bestSeller ? "yes" : "no"}
        onChange={({ currentTarget: { value } }) =>
          go({ bestSeller: value === "" ? undefined : value === "yes" })
        }
        options={[
          { value: "", label: t("bestSellerOptions.all") },
          { value: "yes", label: t("bestSellerOptions.yes") },
          { value: "no", label: t("bestSellerOptions.no") },
        ]}
      />
      <Select
        aria-label={t("sort")}
        value={filters.sort ?? "Newest"}
        onChange={(event) => go({ sort: event.currentTarget.value as Filters["sort"] })}
        options={sorts.map((sort) => ({ value: sort, label: t(`sorts.${sort}`) }))}
      />
    </div>
  );
}
