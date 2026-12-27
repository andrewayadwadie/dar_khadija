"use client";

import { useApi } from "@dar-khadija/api-client";
import { useLocale } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import { usePeriod } from "@/components/PeriodPicker";
import { ReportTable } from "../ReportTable";

export default function Governorates() {
  const t = useTranslations("dashboard.reports");
  const { lang, num, money } = useLocale();
  const query = useApi().useQuery("get", "/api/v1/admin/reports/governorates", {
    params: { query: usePeriod() },
  });
  const data = query.data;
  const values = ({ orders, revenue, deliveryFees }: NonNullable<typeof data>["total"]) => [
    num(orders),
    money(revenue),
    money(deliveryFees),
  ];
  return (
    <ReportTable
      caption={t("tabs.Governorates")}
      headings={[t("governorate"), t("orders"), t("revenue"), t("fees")]}
      rows={data?.rows.map((row) => ({
        key: row.id,
        cells: [<bdi key="name">{lang === "ar" ? row.nameAr : row.nameEn}</bdi>, ...values(row)],
      }))}
      total={data && values(data.total)}
      query={query}
    />
  );
}
