"use client";

import { useApi } from "@dar-khadija/api-client";
import { useTranslations } from "next-intl";
import { usePeriod } from "@/components/PeriodPicker";
import { useItems } from "../Items";
import { ReportTable } from "../ReportTable";

export default function Categories() {
  const t = useTranslations("dashboard.reports");
  const { row, values } = useItems();
  const query = useApi().useQuery("get", "/api/v1/admin/reports/categories", {
    params: { query: usePeriod() },
  });
  const data = query.data;
  return (
    <ReportTable
      caption={t("tabs.Categories")}
      headings={[t("category"), t("pieces"), t("revenue")]}
      rows={data?.rows.flatMap((parent) => [
        row(parent),
        ...parent.children.map((child) => row(child, true)),
      ])}
      total={data && values(data.total)}
      query={query}
    />
  );
}
