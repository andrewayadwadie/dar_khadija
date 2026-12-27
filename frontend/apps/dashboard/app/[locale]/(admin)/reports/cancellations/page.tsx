"use client";

import { useApi } from "@dar-khadija/api-client";
import { formatNumber } from "@dar-khadija/i18n";
import { Alert, Skeleton, StatTile, type StatTileProps, useLocale } from "@dar-khadija/ui";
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
  const figures: StatTileProps[] = [
    { label: t("placed"), value: data && num(data.placed) },
    { label: t("open"), value: data && num(data.open) },
    { label: t("delivered"), value: data && num(data.delivered) },
    { label: t("cancelled"), value: data && num(data.cancelled) },
    { label: t("returned"), value: data && num(data.returned) },
    { label: t("cancelledRate"), value: data && rate(data.cancelledRate) },
    { label: t("returnedRate"), value: data && rate(data.returnedRate) },
    {
      label: t("returnedValue"),
      value: data && money(data.returnedLinesValue),
      note: t("valueNote"),
    },
  ];
  return (
    <>
      {!query.isLoadingError && (
        <dl className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {figures.map((figure) => (
            <StatTile key={figure.label} {...figure} />
          ))}
        </dl>
      )}
      {/* Only the answer says whether the note is there, which moves the table. So they come together. */}
      {query.isPending ? (
        <Skeleton className="h-72 rounded-lg!" />
      ) : (
        <>
          {data && data.open > 0 && (
            <Alert tone="warning">
              {t("openNote", { count: data.open, shown: num(data.open) })}
            </Alert>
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
      )}
    </>
  );
}
