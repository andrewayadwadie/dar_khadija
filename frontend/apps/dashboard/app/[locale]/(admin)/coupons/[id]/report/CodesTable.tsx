"use client";

import { type components, useApi } from "@dar-khadija/api-client";
import { keepPreviousData } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { usePathname, useSearchParams } from "next/navigation";
import { CopyButton } from "@/components/CopyButton";
import { type Column, DataTable } from "@/components/DataTable";
import { PAGE_SIZE, pageOf, pagePath } from "./pages";
import { ReportSection } from "./ReportSection";
import { OrderLink } from "./UsesTable";

type Code = components["schemas"]["CouponCodeRow"];

/** The codes of a batch, each with the order that used it. */
export function CodesTable({ id, file }: { id: number; file: string }) {
  const t = useTranslations("dashboard.coupons.report");
  const tList = useTranslations("dashboard.coupons");
  const path = usePathname();
  const search = useSearchParams();
  const page = pageOf(search, "codes");
  const api = useApi();
  const params = { path: { id } };
  const codes = api.useQuery(
    "get",
    "/api/v1/admin/coupons/{id}/codes",
    { params: { ...params, query: { page, pageSize: PAGE_SIZE } } },
    { placeholderData: keepPreviousData },
  );
  const save = api.useMutation("post", "/api/v1/admin/coupons/{id}/codes/export");

  const columns: Column<Code>[] = [
    {
      id: "code",
      header: t("codeColumns.code"),
      cell: ({ code }) => (
        <div className="flex items-center gap-2">
          <bdi dir="ltr" className="font-semibold whitespace-nowrap text-ink-heading">
            {code}
          </bdi>
          <CopyButton text={code} label={tList("copyCode", { code })} iconOnly />
        </div>
      ),
    },
    {
      id: "order",
      header: t("codeColumns.order"),
      cell: ({ orderId, orderNumber }) =>
        orderId === null || orderNumber === null ? (
          <span className="text-ink-muted">{t("notUsed")}</span>
        ) : (
          <OrderLink id={orderId} number={orderNumber} />
        ),
    },
  ];

  return (
    <ReportSection
      title={t("codes")}
      lead={t("codesLead")}
      file={`${file}-codes`}
      onExport={() => save.mutateAsync({ params, parseAs: "text" })}
    >
      <DataTable<Code>
        caption={t("codes")}
        columns={columns}
        rows={codes.data?.items ?? []}
        rowKey={({ code }) => code}
        loading={!codes.data && !codes.isError}
        error={codes.isError}
        onRetry={() => void codes.refetch()}
        empty={null}
        paging={
          codes.data && {
            page,
            pageSize: PAGE_SIZE,
            total: codes.data.total,
            href: (next) => pagePath(path, new URLSearchParams(search), "codes", next),
          }
        }
      />
    </ReportSection>
  );
}
