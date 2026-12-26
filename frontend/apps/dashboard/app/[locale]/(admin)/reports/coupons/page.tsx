"use client";

import { useApi } from "@dar-khadija/api-client";
import { useLocale } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { usePeriod } from "@/components/PeriodPicker";
import { ReportTable } from "../ReportTable";

export default function Coupons() {
  const t = useTranslations("dashboard.reports");
  const { lang, num, money } = useLocale();
  const query = useApi().useQuery("get", "/api/v1/admin/reports/coupons", {
    params: { query: usePeriod() },
  });
  const data = query.data;
  const values = ({
    orders,
    discount,
    waivedDelivery,
    revenue,
  }: NonNullable<typeof data>["total"]) => [
    num(orders),
    money(discount),
    money(waivedDelivery),
    money(revenue),
  ];
  return (
    <ReportTable
      caption={t("tabs.Coupons")}
      headings={[t("coupon"), t("orders"), t("discount"), t("waived"), t("revenue")]}
      rows={data?.rows.map((row) => ({
        key: row.id ?? "none",
        cells: [
          row.id ? (
            <Link
              key="code"
              href={`/${lang}/coupons/${row.id}/report`}
              className="font-semibold wrap-anywhere text-accent-text underline"
            >
              <bdi dir="ltr">{row.code}</bdi>
            </Link>
          ) : (
            t("noCoupon")
          ),
          ...values(row),
        ],
      }))}
      total={data && values(data.total)}
      query={query}
    />
  );
}
