"use client";

import { Button, Icon, IconButton, Skeleton, useLocale } from "@dar-khadija/ui";
import {
  type ColumnDef,
  flexRender,
  type RowData,
  tableFeatures,
  useTable,
} from "@tanstack/react-table";
import { ArrowDown, ArrowDownUp, ArrowUp, ChevronLeft, ChevronRight } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { Fragment, type ReactNode, useMemo } from "react";

type Key = string | number;
type Direction = "asc" | "desc";

export interface Column<Row> {
  id: string;
  header: ReactNode;
  cell: (row: Row) => ReactNode;
  /** The orders the API offers for it, in the order a click goes through them. */
  sortable?: readonly Direction[];
  /** For the cells, such as a fixed width. */
  className?: string;
}

/** The order the API was asked for. Null: the API's own. */
export type Sorting = { id: string; desc: boolean } | null;

export interface Selection<Row> {
  /** Kept across pages: keys that are not on this page stay as they are. */
  selected: readonly Key[];
  onChange: (selected: Key[]) => void;
  /** Read out with the row's checkbox. */
  rowLabel: (row: Row) => string;
}

export interface Paging {
  /** From 1. */
  page: number;
  pageSize: number;
  total: number;
  /** A page is a link, so it can be reloaded, sent and gone back to. */
  href: (page: number) => string;
}

export interface DataTableProps<Row> {
  /** Read out as the table's name. */
  caption: string;
  /** Label each value in a stacked row on narrow screens. */
  cards?: boolean;
  /** One cell per column, starting with a label. Independent of the page of results. */
  summary?: ReactNode[];
  columns: Column<Row>[];
  rows: Row[];
  rowKey: (row: Row) => Key;
  /** Shown when there are no rows. */
  empty: ReactNode;
  loading?: boolean;
  /** The rows could not be loaded. */
  error?: boolean;
  onRetry?: () => void;
  /** More about a row, shown under it. Nothing when the row is closed. */
  details?: (row: Row) => ReactNode;
  /** The API sorts; the table only asks. Without onSortingChange no column can be sorted. */
  sorting?: Sorting;
  onSortingChange?: (sorting: Sorting) => void;
  /** A checkbox per row, and one for the whole page. */
  selection?: Selection<Row>;
  /** In the API's `{ items, page, pageSize, total }` shape. */
  paging?: Paging;
}

const LOADING_ROWS = 5;
const cell = "px-4 py-3 text-start";
const checkbox =
  "peer size-5.5 flex-none cursor-pointer appearance-none rounded-xs border-[1.5px] border-line-strong bg-surface-raised checked:border-secondary checked:bg-secondary indeterminate:border-secondary indeterminate:bg-secondary disabled:cursor-not-allowed disabled:opacity-45";
const sortIcons = { asc: ArrowUp, desc: ArrowDown, none: ArrowDownUp };
/** Rows come sorted and paged from the API, so the table needs only its core. */
const features = tableFeatures({});

/** The order after a click: through the column's own orders, then back to the API's. */
function nextSorting(column: string, directions: readonly Direction[], now: Sorting): Sorting {
  const at = now?.id === column ? directions.indexOf(now.desc ? "desc" : "asc") : -1;
  const next = directions[at + 1];
  return next ? { id: column, desc: next === "desc" } : null;
}

/**
 * A table on TanStack Table whose rows come a page at a time from the API: it sorts, pages and
 * selects by asking, and the page around it fetches. Filters belong to that page too.
 */
export function DataTable<Row extends RowData>({
  caption,
  cards,
  summary,
  columns,
  rows,
  rowKey,
  empty,
  loading,
  error,
  onRetry,
  details,
  sorting = null,
  onSortingChange,
  selection,
  paging,
}: DataTableProps<Row>) {
  const t = useTranslations("dashboard");
  const selected = useMemo(() => new Set(selection?.selected), [selection?.selected]);
  const keys = rows.map(rowKey);
  const onPage = keys.filter((key) => selected.has(key)).length;
  const allOnPage = keys.length > 0 && onPage === keys.length;

  function select(changed: readonly Key[], on: boolean) {
    if (!selection) return;
    selection.onChange(
      on
        ? [...selection.selected, ...changed.filter((key) => !selected.has(key))]
        : selection.selected.filter((key) => !changed.includes(key)),
    );
  }

  const definitions = useMemo<ColumnDef<typeof features, Row>[]>(() => {
    const own: ColumnDef<typeof features, Row>[] = columns.map((column) => ({
      id: column.id,
      header: () => column.header,
      cell: ({ row }) => column.cell(row.original),
      meta: column,
    }));
    return selection ? [{ id: "select" }, ...own] : own;
  }, [columns, selection]);

  const table = useTable({
    features,
    data: rows,
    columns: definitions,
    getRowId: (row) => String(rowKey(row)),
  });
  const width = definitions.length;

  const cardCell = cards ? "max-sm:flex max-sm:justify-between max-sm:gap-3 max-sm:py-1.5" : "";
  // A cell alone in its row is as wide as the row, so what it says stays in the middle.
  const wholeRow = `px-4 py-12 text-center ${cards ? "max-sm:block" : ""}`;
  const cardLabel = (label: ReactNode) =>
    cards && (
      <span className="text-ink-muted sm:hidden" aria-hidden>
        {label}
      </span>
    );

  let body: ReactNode;
  if (error) {
    body = (
      <tr>
        <td colSpan={width} className={wholeRow}>
          <div role="alert" className="grid justify-items-center gap-3 text-ink-muted">
            {t("common.loadFailed")}
            {onRetry && (
              <Button variant="outline" size="sm" onClick={onRetry}>
                {t("common.retry")}
              </Button>
            )}
          </div>
        </td>
      </tr>
    );
  } else if (loading) {
    body = Array.from({ length: LOADING_ROWS }, (_, row) => (
      <tr key={row}>
        {definitions.map(({ id, meta }) => (
          <td key={id} className={`${cell} ${(meta as Column<Row> | undefined)?.className ?? ""}`}>
            <Skeleton className="h-5" />
          </td>
        ))}
      </tr>
    ));
  } else if (rows.length === 0) {
    body = (
      <tr>
        <td colSpan={width} className={`${wholeRow} text-ink-muted`}>
          {empty}
        </td>
      </tr>
    );
  } else {
    body = table.getRowModel().rows.map((row) => {
      const more = details?.(row.original);
      const key = rowKey(row.original);
      const isSelected = selected.has(key);
      return (
        <Fragment key={row.id}>
          <tr
            aria-selected={selection ? isSelected : undefined}
            className={
              more
                ? "border-b-0! bg-surface-sunken"
                : isSelected
                  ? "bg-surface-brand/40"
                  : "hover:bg-surface-sunken/50"
            }
          >
            {row.getAllCells().map((data) => {
              const column = data.column.columnDef.meta as Column<Row> | undefined;
              return (
                <td key={data.id} className={`${cell} ${column?.className ?? ""} ${cardCell}`}>
                  {cardLabel(column?.header)}
                  {selection && data.column.id === "select" ? (
                    <CheckBox
                      label={t("table.selectRow", { name: selection.rowLabel(row.original) })}
                      checked={isSelected}
                      onChange={(on) => select([key], on)}
                    />
                  ) : (
                    // Called, not rendered as a component: a page that makes its columns anew on
                    // every render would otherwise lose the focus and the work of its buttons.
                    column?.cell(row.original)
                  )}
                </td>
              );
            })}
          </tr>
          {more && (
            <tr className="bg-surface-sunken">
              <td colSpan={width} className="px-4 pb-4">
                {more}
              </td>
            </tr>
          )}
        </Fragment>
      );
    });
  }

  return (
    <div className="grid gap-4">
      {/* Wide tables scroll inside this box, also with the keyboard. It is "relative" so that it also
          clips the labels for screen readers, which would otherwise widen the page. */}
      <div
        role="group"
        aria-label={caption}
        tabIndex={0}
        className="relative overflow-x-auto rounded-lg border border-line bg-surface-raised"
      >
        <table
          aria-busy={loading}
          className={`w-full text-label font-normal text-ink ${cards ? "max-sm:[&_tbody_tr]:block max-sm:[&_tbody_tr]:py-3 max-sm:[&_thead]:sr-only" : ""}`}
        >
          <caption className="sr-only">{caption}</caption>
          <thead className="bg-surface-sunken text-body-sm text-ink-muted">
            {table.getHeaderGroups().map((group) => (
              <tr key={group.id}>
                {group.headers.map((header) => {
                  const { id, column } = header;
                  const own = column.columnDef.meta as Column<Row> | undefined;
                  const direction = sorting?.id === id && (sorting.desc ? "desc" : "asc");
                  const canSort = Boolean(onSortingChange && own?.sortable?.length);
                  return (
                    <th
                      key={id}
                      scope="col"
                      aria-sort={
                        direction ? (direction === "asc" ? "ascending" : "descending") : undefined
                      }
                      className={`${cell} font-semibold whitespace-nowrap ${own?.className ?? ""}`}
                    >
                      {selection && id === "select" ? (
                        <CheckBox
                          label={t("table.selectAll")}
                          checked={allOnPage}
                          indeterminate={onPage > 0 && !allOnPage}
                          disabled={keys.length === 0 || loading || error}
                          onChange={() => select(keys, !allOnPage)}
                        />
                      ) : own && canSort ? (
                        <button
                          type="button"
                          onClick={() =>
                            onSortingChange?.(nextSorting(id, own.sortable ?? [], sorting))
                          }
                          className="-mx-1 inline-flex items-center gap-1.5 rounded-xs px-1 hover:text-ink focus-visible:outline-2 focus-visible:outline-focus"
                        >
                          {flexRender(column.columnDef.header, header.getContext())}
                          <Icon
                            name={sortIcons[direction || "none"]}
                            size={16}
                            className={direction ? "text-ink" : "opacity-60"}
                          />
                        </button>
                      ) : (
                        flexRender(column.columnDef.header, header.getContext())
                      )}
                    </th>
                  );
                })}
              </tr>
            ))}
          </thead>
          <tbody className="divide-y divide-line">{body}</tbody>
          {summary && rows.length > 0 && !loading && !error && (
            <tfoot className="border-t border-line bg-surface-brand/40 font-bold text-ink-heading tabular-nums">
              <tr className={cards ? "max-sm:block max-sm:py-3" : undefined}>
                <th scope="row" className={`${cell} ${cardCell}`}>
                  {summary[0]}
                </th>
                {columns.slice(1).map((column, i) => {
                  const value = summary[i + 1];
                  return (
                    <td
                      key={column.id}
                      className={`${cell} ${cards && value == null ? "max-sm:hidden" : cardCell}`}
                    >
                      {value != null && cardLabel(column.header)}
                      {value}
                    </td>
                  );
                })}
              </tr>
            </tfoot>
          )}
        </table>
      </div>
      {paging && !error && !loading && <Pages table={caption} {...paging} shown={rows.length} />}
    </div>
  );
}

function CheckBox({
  label,
  checked,
  indeterminate = false,
  disabled,
  onChange,
}: {
  label: string;
  checked: boolean;
  indeterminate?: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <span className="relative flex size-5.5">
      <input
        type="checkbox"
        aria-label={label}
        checked={checked}
        disabled={disabled}
        // Only a script can set "some are selected".
        ref={(input) => {
          if (input) input.indeterminate = indeterminate;
        }}
        onChange={(event) => onChange(event.currentTarget.checked)}
        className={checkbox}
      />
      <Icon
        name={indeterminate ? "minus" : "check"}
        size={14}
        className={`pointer-events-none absolute start-1 top-1 text-on-secondary ${
          indeterminate ? "block" : "hidden peer-checked:block"
        }`}
      />
    </span>
  );
}

/** The pages to offer: the first, the last, and the ones next to this one. Null is a gap. */
export function pageList(page: number, last: number): (number | null)[] {
  const near = new Set([1, last, page - 1, page, page + 1]);
  const pages = [...near].filter((n) => n >= 1 && n <= last).sort((a, b) => a - b);
  return pages.flatMap((n, at) => {
    const before = pages[at - 1];
    if (before === undefined || n === before + 1) return [n];
    // One missing page is shown itself, not as a gap.
    return n === before + 2 ? [before + 1, n] : [null, n];
  });
}

function Pages({
  table,
  page,
  pageSize,
  total,
  href,
  shown,
}: Paging & { table: string; shown: number }) {
  const t = useTranslations("dashboard.table");
  const { num, dir } = useLocale();
  const before = (page - 1) * pageSize;
  const last = Math.max(1, Math.ceil(total / pageSize));
  const [Back, Forward] = dir === "rtl" ? [ChevronRight, ChevronLeft] : [ChevronLeft, ChevronRight];
  const step =
    "grid size-10 place-items-center rounded-full text-label text-ink hover:bg-surface-sunken focus-visible:outline-2 focus-visible:outline-focus";

  return (
    <nav
      aria-label={t("pages", { table })}
      className="flex flex-wrap items-center justify-between gap-4"
    >
      <p role="status" className="text-body-sm text-ink-muted">
        {shown > 0 &&
          t("range", { from: num(before + 1), to: num(before + shown), total: num(total) })}
      </p>
      {last > 1 && (
        <ol className="flex items-center gap-1">
          <li>
            <IconButton
              icon={Back}
              size="sm"
              variant="outline"
              label={t("previous")}
              href={page > 1 ? href(page - 1) : undefined}
              disabled={page <= 1}
            />
          </li>
          {pageList(page, last).map((n, at) =>
            n === null ? (
              <li key={`gap-${at}`} aria-hidden className="px-1 text-ink-muted">
                …
              </li>
            ) : (
              <li key={n}>
                {n === page ? (
                  <span
                    aria-current="page"
                    className={`${step} bg-secondary text-on-secondary hover:bg-secondary`}
                  >
                    {num(n)}
                  </span>
                ) : (
                  <Link href={href(n)} aria-label={t("page", { page: num(n) })} className={step}>
                    {num(n)}
                  </Link>
                )}
              </li>
            ),
          )}
          <li>
            <IconButton
              icon={Forward}
              size="sm"
              variant="outline"
              label={t("next")}
              href={page < last ? href(page + 1) : undefined}
              disabled={page >= last}
            />
          </li>
        </ol>
      )}
    </nav>
  );
}
