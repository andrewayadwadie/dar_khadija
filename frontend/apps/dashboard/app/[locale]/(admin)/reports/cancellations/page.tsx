"use client";

import { useApi } from "@dar-khadija/api-client";
import { formatNumber } from "@dar-khadija/i18n";
import { Alert, Skeleton, useLocale } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import { usePeriod } from "@/components/PeriodPicker";
import { ReportTable } from "../ReportTable";

export default function Cancellations() {
  const t = useTranslations("dashboard.reports");
  const reason = useTranslations("dashboard.orders.reasons");
  const { lang, num, money } = useLocale();
  const query = useApi().useQuery("get", "/api/v1/admin/reports/cancellations", {
    params: { query: usePeriod() },
  });
  const data = query.data;
  const rate = (n: number | null) =>
    n === null ? "—" : formatNumber(n, lang, { style: "percent" });
  const figures = data && [
    [t("placed"), num(data.placed)],
    [t("open"), num(data.open)],
    [t("delivered"), num(data.delivered)],
    [t("cancelled"), num(data.cancelled)],
    [t("returned"), num(data.returned)],
    [t("cancelledRate"), rate(data.cancelledRate)],
    [t("returnedRate"), rate(data.returnedRate)],
    [t("returnedValue"), money(data.returnedLinesValue), t("valueNote")],
  ];
  return (
    <>
      {figures ? (
        <dl className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {figures.map(([label, value, note]) => (
            <div
              key={label}
              className="grid content-start gap-1 rounded-lg border border-line bg-surface-raised p-5"
            >
              <dt className="text-label text-ink-muted">{label}</dt>
              <dd className="font-display text-heading-2 text-ink-heading tabular-nums">{value}</dd>
              {note && <dd className="text-body-sm text-ink-muted">{note}</dd>}
            </div>
          ))}
        </dl>
      ) : query.isLoading ? (
        <Skeleton className="h-72" />
      ) : null}
      {data && data.open > 0 && (
        <Alert tone="warning">{t("openNote", { count: data.open, shown: num(data.open) })}</Alert>
      )}
      <ReportTable
        caption={t("tabs.Cancellations")}
        headings={[t("reason"), t("by"), t("count")]}
        rows={data?.byReason.map((row) => ({
          key: row.by + row.reason,
          cells: [reason(row.reason), t(row.by), num(row.count)],
        }))}
        total={data && [null, num(data.cancelled)]}
        empty={t("noneCancelled")}
        query={query}
      />
    </>
  );
}
