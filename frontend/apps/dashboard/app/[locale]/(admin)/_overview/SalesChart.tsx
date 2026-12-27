"use client";

import { formatMonth, formatShortDate } from "@dar-khadija/i18n";
import { type Bar, BarChart, Skeleton, useLocale } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import { Card } from "@/components/Card";
import { LoadError } from "@/components/PageGuard";
import { type Sales, useOverviewSales } from "./queries";

/** What was delivered and what is still expected, day by day, or month by month in a long period. */
export function SalesChart() {
  const t = useTranslations("dashboard");
  const { lang } = useLocale();
  const { data, isLoadingError, refetch } = useOverviewSales();
  const first = data?.chart.points[0];
  const isMonths = data?.chart.unit === "Month";
  const day = (date: string) => formatShortDate(date, lang);

  // Its line is kept while the days are unknown.
  let lead = "\u00a0";
  if (data && first) {
    const { from, to } = data.range;
    lead =
      first.from < from
        ? t("overview.chart.fourteenDays", { to: day(to) })
        : t("coupons.between", { from: day(from), to: day(to) });
  }

  return (
    <Card title={t(isMonths ? "overview.chart.perMonth" : "overview.chart.perDay")} lead={lead}>
      {isLoadingError ? (
        <LoadError onRetry={() => void refetch()} />
      ) : data ? (
        <Bars {...data.chart} />
      ) : (
        <Skeleton className="h-60 rounded-md!" />
      )}
    </Card>
  );
}

function Bars({ unit, points }: Sales["chart"]) {
  const t = useTranslations("dashboard.overview.chart");
  const { lang, money } = useLocale();
  const isMonths = unit === "Month";

  const bars = points.map(({ from, delivered, expected }): Bar => {
    const label = isMonths ? formatMonth(from, lang) : formatShortDate(from, lang);
    const texts = { delivered: money(delivered), expected: money(expected) };
    return {
      id: from,
      label,
      value: delivered,
      text: texts.delivered,
      stacked: { value: expected, text: texts.expected, total: money(delivered + expected) },
      hint: t("bar", { day: label, ...texts }),
    };
  });

  return (
    <BarChart
      label={t(isMonths ? "perMonth" : "perDay")}
      columns={[t(isMonths ? "month" : "day"), t("delivered"), t("expected")]}
      bars={bars}
      empty={t("empty")}
    />
  );
}
