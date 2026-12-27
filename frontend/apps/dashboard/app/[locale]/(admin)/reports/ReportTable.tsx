import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { DataTable, type Paging } from "@/components/DataTable";

interface Row {
  key: string | number;
  cells: ReactNode[];
}
interface Props {
  caption: string;
  headings: string[];
  rows?: Row[];
  total?: ReactNode[];
  query: { isLoadingError: boolean; refetch: () => Promise<unknown> };
  paging?: Paging;
  empty?: string;
}

/** The API's total always covers the full report, even on a single page of products. */
export function ReportTable({ caption, headings, rows, total, query, paging, empty }: Props) {
  const t = useTranslations("dashboard.reports");
  return (
    <DataTable<Row>
      caption={caption}
      cards
      rows={rows ?? []}
      summary={total && [t("total"), ...total]}
      rowKey={(row) => row.key}
      columns={headings.map((header, i) => ({
        id: String(i),
        header,
        cell: ({ cells }) => <span className="tabular-nums">{cells[i]}</span>,
      }))}
      loading={!rows && !query.isLoadingError}
      error={query.isLoadingError}
      onRetry={() => void query.refetch()}
      empty={empty ?? t("empty")}
      paging={paging}
    />
  );
}
