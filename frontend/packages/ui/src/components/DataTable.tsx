import type { ReactNode } from "react";
import { Skeleton } from "./Skeleton";

export interface DataTableColumn<Row> {
  id: string;
  header: ReactNode;
  cell: (row: Row) => ReactNode;
}

export interface DataTableProps<Row> {
  /** Read out as the table's name. */
  caption: string;
  columns: DataTableColumn<Row>[];
  rows: Row[];
  rowKey: (row: Row) => string | number;
  /** Shown when there are no rows. */
  empty: ReactNode;
  loading?: boolean;
}

const LOADING_ROWS = 5;
const cell = "px-4 py-3 text-start";

/** The frame only. Sorting, filtering and paging arrive with the dashboard's lists. */
export function DataTable<Row>({
  caption,
  columns,
  rows,
  rowKey,
  empty,
  loading,
}: DataTableProps<Row>) {
  return (
    // Wide tables scroll inside this box, also with the keyboard.
    <div
      role="group"
      aria-label={caption}
      tabIndex={0}
      className="overflow-x-auto rounded-md border border-line bg-surface-raised"
    >
      <table aria-busy={loading} className="w-full text-label font-normal text-ink">
        <caption className="sr-only">{caption}</caption>
        <thead className="bg-surface-sunken text-body-sm text-ink-muted">
          <tr>
            {columns.map(({ id, header }) => (
              <th key={id} scope="col" className={`${cell} font-semibold whitespace-nowrap`}>
                {header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {loading ? (
            Array.from({ length: LOADING_ROWS }, (_, row) => (
              <tr key={row}>
                {columns.map(({ id }) => (
                  <td key={id} className={cell}>
                    <Skeleton className="h-5" />
                  </td>
                ))}
              </tr>
            ))
          ) : rows.length === 0 ? (
            <tr>
              <td colSpan={columns.length} className="px-4 py-12 text-center text-ink-muted">
                {empty}
              </td>
            </tr>
          ) : (
            rows.map((row) => (
              <tr key={rowKey(row)} className="hover:bg-surface-sunken/50">
                {columns.map((column) => (
                  <td key={column.id} className={cell}>
                    {column.cell(row)}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
