"use client";

import { useApi } from "@dar-khadija/api-client";
import { formatShortDate } from "@dar-khadija/i18n";
import { BarChart, Chip, Skeleton, useLocale } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import { use } from "react";
import { Card } from "@/components/Card";
import { usePeriod } from "@/components/PeriodPicker";
import { Grouping, groups } from "../Reports";
import { ReportTable } from "../ReportTable";

export default function Sales() {
  const { groupBy, change } = use(Grouping);
  const t = useTranslations("dashboard.reports");
  const { num, lang, money } = useLocale();
  const query = useApi().useQuery("get", "/api/v1/admin/reports/sales", {
    params: { query: { ...usePeriod(), groupBy } },
  });
  const data = query.data;
  const day = (date: string) => formatShortDate(date, lang);
  const label = ({ from, to }: { from: string; to: string }) =>
    from === to ? day(from) : day(from) + " – " + day(to);
  const values = (row: NonNullable<typeof data>["total"]) => [
    num(row.placed),
    num(row.delivered),
    money(row.revenue),
    money(row.discount),
    money(row.deliveryFees),
    money(row.collected),
  ];
  const group = t(`groups.${groupBy}`);
  return (
    <>
      <div role="group" aria-label={t("showBy")} className="flex flex-wrap items-center gap-2">
        <span className="text-label">{t("showBy")}</span>
        {groups.map((g) => (
          <Chip key={g} selected={g === groupBy} onClick={() => change(g)}>
            {t(`groups.${g}`)}
          </Chip>
        ))}
        {groupBy === "Week" && <span className="text-body-sm text-ink-muted">{t("weekNote")}</span>}
      </div>
      {!query.isLoadingError && (
        <Card title={t("revenue")}>
          {data ? (
            <div
              role="group"
              aria-label={t("revenue")}
              tabIndex={0}
              className="min-w-0 overflow-x-auto rounded-xs focus-visible:outline-2 focus-visible:outline-focus"
            >
              {/* Leave room for the bars even when all 366 days are shown on a phone. */}
              <div style={{ minInlineSize: data.total.revenue > 0 ? data.rows.length * 6 : 0 }}>
                <BarChart
                  label={t("revenue") + " · " + group}
                  columns={[group, t("revenue")]}
                  bars={data.rows.map((row) => ({
                    id: row.from,
                    label: label(row),
                    value: row.revenue,
                    text: money(row.revenue),
                  }))}
                  empty={t("empty")}
                />
              </div>
            </div>
          ) : (
            <Skeleton className="h-52" />
          )}
        </Card>
      )}
      <ReportTable
        caption={t("tabs.Sales")}
        headings={[
          group,
          t("placed"),
          t("delivered"),
          t("revenue"),
          t("discounts"),
          t("fees"),
          t("collected"),
        ]}
        query={query}
        rows={data?.rows.map((row) => ({ key: row.from, cells: [label(row), ...values(row)] }))}
        total={data && values(data.total)}
      />
    </>
  );
}
