"use client";

import { useApi } from "@dar-khadija/api-client";
import { useTranslations } from "next-intl";
import { usePathname, useSearchParams } from "next/navigation";
import { usePeriod } from "@/components/PeriodPicker";
import { pageNumber } from "@/lib/page-number";
import { periodPath } from "@/lib/period";
import { useItems } from "../Items";
import { ReportTable } from "../ReportTable";

export default function Products() {
  const t = useTranslations("dashboard.reports");
  const { row, values } = useItems();
  const period = usePeriod();
  const url = periodPath(usePathname(), period);
  const page = pageNumber(useSearchParams());
  const query = useApi().useQuery("get", "/api/v1/admin/reports/products", {
    params: { query: { ...period, page } },
  });
  const data = query.data;
  const href = (n: number) => (n === 1 ? url : url + (url.includes("?") ? "&" : "?") + "page=" + n);
  return (
    <ReportTable
      caption={t("tabs.Products")}
      headings={[t("product"), t("pieces"), t("revenue")]}
      rows={data?.items.map((product) => row(product))}
      total={data && values(data.totals)}
      query={query}
      paging={data && { ...data, href }}
    />
  );
}
