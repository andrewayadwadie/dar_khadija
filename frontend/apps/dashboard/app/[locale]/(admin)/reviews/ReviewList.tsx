"use client";

import { useApi } from "@dar-khadija/api-client";
import { Alert, Checkbox, Chip, Select, useLocale } from "@dar-khadija/ui";
import { keepPreviousData } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { type RefObject, startTransition, useEffect, useOptimistic, useRef, useState } from "react";
import { DataTable } from "@/components/DataTable";
import { PageHeader } from "@/components/PageHeader";
import { type PickedProduct, ProductPicker } from "@/components/pickers/ProductPicker";
import { usePermissions } from "@/lib/auth/use-permissions";
import { useDialogState } from "@/lib/use-dialog-state";
import { BulkBar, BulkResult, type Outcome, useDecide } from "./BulkBar";
import { useColumns } from "./columns";
import {
  type Filters,
  filtersPath,
  listQuery,
  MAX_STARS,
  readFilters,
  type ReviewStatus,
  tabs,
} from "./filters";
import { ReviewDrawer } from "./ReviewDrawer";
import {
  PAGE_SIZE,
  type Review,
  REVIEWS,
  useRefreshReviews,
  useReviewCounts,
  useReviewNames,
} from "./reviews";

/** Every review for an admin, beginning with the comments that wait for a decision. */
export function ReviewList() {
  const t = useTranslations("dashboard.reviews");
  const { admin, can } = usePermissions();
  const canWrite = can("reviews.write");
  const path = usePathname();
  const router = useRouter();
  const filters = readFilters(useSearchParams());
  const { rowName } = useReviewNames();
  const refresh = useRefreshReviews();
  const drawer = useDialogState<Review>();
  const box = useRef<HTMLDivElement>(null);
  const focus = useRowFocus(box);

  const list = useApi().useQuery(
    "get",
    REVIEWS,
    { params: { query: { ...listQuery(filters), pageSize: PAGE_SIZE } } },
    { placeholderData: keepPreviousData },
  );
  const rows = list.data?.items ?? [];

  // A selection belongs to one page: she decides on what she has read. It keeps each review as it
  // was when she ticked it, so a comment that changes afterwards is not decided on unread.
  const scope = filtersPath("", filters);
  const [selection, setSelection] = useState<{ scope: string; reviews: Review[] }>();
  // One that left the list, for example after a decision in the drawer, is let go.
  const ticked =
    selection?.scope === scope
      ? selection.reviews.filter(({ id }) => rows.some((row) => row.id === id))
      : [];
  const tick = (reviews: Review[]) => setSelection({ scope, reviews });

  const [outcome, setOutcome] = useState<Outcome>();
  const decide = useDecide((done) => {
    setOutcome(done);
    setSelection(undefined);
  });
  async function decideOnTicked(status: ReviewStatus) {
    focus.at(rows.findIndex(({ id }) => id === ticked[0]?.id));
    await decide.send(ticked, status);
    focus.restore();
  }

  /** She has read the newer one in the drawer, so her tick now means that one. */
  async function afterChange(review?: Review) {
    if (review) {
      setSelection(
        (now) =>
          now && {
            ...now,
            reviews: now.reviews.map((other) => (other.id === review.id ? review : other)),
          },
      );
    }
    await refresh();
    focus.restore();
  }

  // The decisions on a last page can empty it; the list then goes to the page before.
  const total = list.data?.total ?? 0;
  const last = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const isPastTheEnd = list.data !== undefined && !list.isPlaceholderData && filters.page > last;
  useEffect(() => {
    if (isPastTheEnd) router.replace(filtersPath(path, { ...filters, page: last }));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once for each time it happens
  }, [isPastTheEnd]);

  const columns = useColumns({
    onOpen: (review) => {
      focus.at(rows.indexOf(review));
      drawer.show(review);
    },
  });
  const onlyWaiting = filters.tab === "Pending" && !filters.stars && !filters.productId;

  return (
    <div ref={box} tabIndex={-1} className="flex min-w-0 flex-col gap-6 outline-none">
      <PageHeader title={t("title")} lead={t("lead")} />
      {admin && !canWrite && <Alert tone="info">{t("readOnly")}</Alert>}
      <Tabs filters={filters} />
      <FilterBar filters={filters} rows={rows} />
      {outcome && <BulkResult outcome={outcome} onClose={() => setOutcome(undefined)} />}
      {canWrite && ticked.length > 0 && (
        <BulkBar
          tab={filters.tab}
          count={ticked.length}
          onDecide={(status) => void decideOnTicked(status)}
          onClear={() => tick([])}
          pending={decide.pending}
        />
      )}
      <DataTable<Review>
        caption={t("title")}
        columns={columns}
        rows={rows}
        rowKey={({ id }) => id}
        loading={(!list.data && !list.isError) || (rows.length === 0 && total > 0)}
        error={list.isError && !list.data}
        onRetry={() => void list.refetch()}
        empty={t(onlyWaiting ? "emptyPending" : "empty")}
        selection={
          canWrite
            ? {
                selected: ticked.map(({ id }) => id),
                onChange: (ids) =>
                  tick(
                    ids.flatMap(
                      (id) =>
                        ticked.find((review) => review.id === id) ??
                        rows.find((review) => review.id === id) ??
                        [],
                    ),
                  ),
                rowLabel: rowName,
              }
            : undefined
        }
        paging={
          list.data && {
            page: filters.page,
            pageSize: PAGE_SIZE,
            total,
            href: (page) => filtersPath(path, { ...filters, page }),
          }
        }
      />
      {drawer.subject && (
        <ReviewDrawer
          key={drawer.visit}
          first={drawer.subject}
          canWrite={canWrite}
          open={drawer.open}
          onClose={() => {
            drawer.close();
            focus.restore();
          }}
          onChange={(review) => void afterChange(review)}
        />
      )}
    </div>
  );
}

/**
 * Keeps the keyboard in the list when the row or the bar that had the focus goes away: on the row
 * that took its place, or on the list when none is left.
 */
function useRowFocus(box: RefObject<HTMLElement | null>) {
  const index = useRef(0);

  return {
    at: (row: number) => {
      index.current = Math.max(0, row);
    },
    restore: () =>
      // After the rows of the new answer are on the page.
      setTimeout(() => {
        const active = document.activeElement;
        const isLost =
          !active || active === document.body || active.closest("dialog:not([open])") !== null;
        if (!isLost) return;
        const rows = box.current?.querySelectorAll<HTMLElement>("[data-review]");
        (rows?.[Math.min(index.current, rows.length - 1)] ?? box.current)?.focus();
      }),
  };
}

function Tabs({ filters }: { filters: Filters }) {
  const t = useTranslations("dashboard.reviews");
  const { num } = useLocale();
  const router = useRouter();
  const path = usePathname();
  const counts = useReviewCounts({ withComment: filters.withComment }).data;
  const byTab = counts && {
    Pending: counts.pending,
    Approved: counts.approved,
    Declined: counts.declined,
    All: counts.pending + counts.approved + counts.declined,
  };

  return (
    <div role="group" aria-label={t("statusFilter")} className="flex flex-wrap gap-2">
      {tabs.map((tab) => (
        <Chip
          key={tab}
          selected={tab === filters.tab}
          onClick={() =>
            router.push(filtersPath(path, { ...filters, tab, page: 1 }), { scroll: false })
          }
          className="px-4"
        >
          {t(`statuses.${tab}`)}{" "}
          {/* Room for the number from the start, so the tabs do not move when it comes. */}
          <span className="inline-block min-w-[4ch] text-start tabular-nums">
            {byTab && num(byTab[tab])}
          </span>
        </Chip>
      ))}
    </div>
  );
}

/** Each choice applies at once. */
function FilterBar({ filters, rows }: { filters: Filters; rows: Review[] }) {
  const t = useTranslations("dashboard.reviews");
  const { num } = useLocale();
  const router = useRouter();
  const path = usePathname();
  // What she chose shows at once, while the address is on its way.
  const [chosen, choose] = useOptimistic(filters);
  const [product, setProduct] = useFilteredProduct(chosen.productId, rows);
  const go = (next: Partial<Filters>) =>
    startTransition(() => {
      const wanted = { ...chosen, ...next, page: 1 };
      choose(wanted);
      router.replace(filtersPath(path, wanted), { scroll: false });
    });

  return (
    <div
      role="search"
      aria-label={t("filters")}
      className="grid items-start gap-x-4 gap-y-3 sm:grid-cols-2 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_auto]"
    >
      <ProductPicker
        label={t("product")}
        max={1}
        value={product ? [product] : []}
        onChange={([picked]) => {
          setProduct(picked);
          go({ productId: picked?.id });
        }}
      />
      <Select
        label={t("starsFilter")}
        value={chosen.stars ?? ""}
        onChange={({ currentTarget: { value } }) => go({ stars: Number(value) || undefined })}
        options={[
          { value: "", label: t("allStars") },
          ...Array.from({ length: MAX_STARS }, (_, at) => MAX_STARS - at).map((stars) => ({
            value: String(stars),
            label: t("stars", { count: stars, shown: num(stars) }),
          })),
        ]}
      />
      <Checkbox
        label={t("withComment")}
        checked={chosen.withComment}
        onChange={({ currentTarget: { checked } }) => go({ withComment: checked })}
        className="sm:col-span-2 xl:col-span-1 xl:mt-10"
      />
    </div>
  );
}

/** The product in the address, with a name from the first place that knows it. */
function useFilteredProduct(id: number | undefined, rows: Review[]) {
  const [chosen, setChosen] = useState<PickedProduct>();
  const known = chosen?.id === id ? chosen : rows.find(({ product }) => product.id === id)?.product;
  const asked = useApi().useQuery(
    "get",
    "/api/v1/admin/products/{id}",
    { params: { path: { id: id ?? 0 } } },
    { enabled: id !== undefined && !known },
  ).data;

  const product: PickedProduct | undefined =
    id === undefined
      ? undefined
      : {
          id,
          nameAr: known?.nameAr ?? asked?.nameAr ?? null,
          nameEn: known?.nameEn ?? asked?.nameEn ?? null,
          isDeleted: known?.isDeleted ?? false,
        };
  return [product, setChosen] as const;
}
