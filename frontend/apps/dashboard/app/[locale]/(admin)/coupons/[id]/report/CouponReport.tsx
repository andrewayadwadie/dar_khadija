"use client";

import { type components, useApi } from "@dar-khadija/api-client";
import { formatShortDate } from "@dar-khadija/i18n";
import { BarChart, Button, Skeleton, useLocale } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { Card } from "@/components/Card";
import { LoadError } from "@/components/PageGuard";
import { PageHeader } from "@/components/PageHeader";
import { errorCode } from "@/lib/use-error-text";
import { CouponStatusBadge, useDiscountText } from "../../columns";
import { CouponNotFound } from "../../CouponEditor";
import { COUPON } from "../../coupons";
import { CodesTable } from "./CodesTable";
import { UsesTable } from "./UsesTable";

type Report = components["schemas"]["CouponReport"];

/** What a coupon did: its figures, the uses of each day, the orders, and the codes of a batch. */
export function CouponReport({ id }: { id: number }) {
  const t = useTranslations("dashboard.coupons");
  const { lang } = useLocale();
  const discountOf = useDiscountText();
  const api = useApi();
  const params = { path: { id } };
  const { data: coupon, ...asked } = api.useQuery("get", COUPON, { params });
  const report = api.useQuery("get", "/api/v1/admin/coupons/{id}/report", { params });

  if (errorCode(asked.error) === "COUPON_NOT_FOUND") return <CouponNotFound />;
  if (!coupon && asked.isError) return <LoadError onRetry={() => void asked.refetch()} />;
  if (!coupon)
    return (
      <div role="status" aria-label={t("report.crumb")} className="grid gap-6">
        <Skeleton className="h-24 rounded-lg!" />
        <Skeleton className="h-32 rounded-lg!" />
        <Skeleton className="h-72 rounded-lg!" />
      </div>
    );

  const list = `/${lang}/coupons`;
  // A batch goes by its prefix.
  const file = `coupon-${coupon.code ?? coupon.codePrefix}`;
  return (
    <>
      <PageHeader
        title={t("report.title", { name: coupon.name })}
        lead={discountOf(coupon)}
        breadcrumbs={[
          { label: t("title"), href: list },
          { label: coupon.name, href: `${list}/${id}` },
          { label: t("report.crumb") },
        ]}
        action={
          <Button variant="outline" href={`${list}/${id}`}>
            {t(coupon.status === "Archived" ? "view" : "edit")}
          </Button>
        }
      />
      <div className="-mt-3">
        <CouponStatusBadge status={coupon.status} />
      </div>
      <p className="text-body-sm text-ink-muted">{t("report.basis")}</p>
      {report.isError && !report.data ? (
        <LoadError onRetry={() => void report.refetch()} />
      ) : (
        <>
          <Figures report={report.data} />
          <PerDay days={report.data?.usesPerDay} />
        </>
      )}
      <UsesTable id={id} file={file} />
      {coupon.codePrefix !== null && <CodesTable id={id} file={file} />}
    </>
  );
}

function Figures({ report }: { report: Report | undefined }) {
  const t = useTranslations("dashboard.coupons.report");
  const { num, money } = useLocale();
  const count = (value: number) => (value > 0 ? num(value) : undefined);
  const cancelled = report && count(report.cancelledOrders);
  const returned = report && count(report.returnedOrders);

  const figures: { name: string; value?: string; notes: (string | false | undefined)[] }[] = [
    {
      name: t("uses"),
      value: report && num(report.uses),
      notes: [
        cancelled && t("cancelled", { shown: cancelled }),
        returned && t("returned", { shown: returned }),
      ],
    },
    { name: t("customers"), value: report && num(report.customers), notes: [] },
    {
      name: t("discountTotal"),
      value: report && money(report.discountTotal),
      notes: [
        report &&
          report.shippingDiscountTotal > 0 &&
          t("shippingPart", { amount: money(report.shippingDiscountTotal) }),
      ],
    },
    { name: t("revenue"), value: report && money(report.revenue), notes: [t("revenueNote")] },
    {
      name: t("averageOrder"),
      value: report && (report.averageOrder === null ? "—" : money(report.averageOrder)),
      notes: [],
    },
  ];

  return (
    <dl aria-label={t("figures")} className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
      {figures.map(({ name, value, notes }) => (
        <div
          key={name}
          className="grid content-start gap-1 rounded-lg border border-line bg-surface-raised p-5"
        >
          <dt className="text-label text-ink-muted">{name}</dt>
          <dd className="font-display text-heading-2 text-ink-heading tabular-nums xl:text-heading-3">
            {value ?? <Skeleton className="h-9 w-24" />}
          </dd>
          {notes.map(
            (note) =>
              note && (
                <dd key={note} className="text-body-sm text-ink-muted">
                  {note}
                </dd>
              ),
          )}
        </div>
      ))}
    </dl>
  );
}

function PerDay({ days }: { days: Report["usesPerDay"] | undefined }): ReactNode {
  const t = useTranslations("dashboard.coupons");
  const { lang, num } = useLocale();
  const day = (date: string) => formatShortDate(date, lang);
  const [first, last] = [days?.[0], days?.at(-1)];

  return (
    <Card
      title={t("report.perDay")}
      lead={first && last ? t("between", { from: day(first.date), to: day(last.date) }) : undefined}
    >
      {days ? (
        <BarChart
          label={t("report.perDay")}
          columns={[t("report.day"), t("report.uses")]}
          bars={days.map(({ date, uses }) => ({
            id: date,
            label: day(date),
            value: uses,
            text: num(uses),
          }))}
          empty={t("report.noUses")}
        />
      ) : (
        <Skeleton className="h-52" />
      )}
    </Card>
  );
}
