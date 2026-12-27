"use client";

import type { components } from "@dar-khadija/api-client";
import { Badge, type BadgeProps, Price, useLocale } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import { formatShortDate, formatTime } from "@dar-khadija/i18n";
import Link from "next/link";
import type { Column } from "@/components/DataTable";
import { BlockedBadge } from "../customers/columns";
import type { Status } from "./filters";

type OrderRow = components["schemas"]["AdminOrderRow"];

const statusTones: Record<Status, BadgeProps["tone"]> = {
  Pending: "warning",
  Confirmed: "brand",
  Preparing: "brand",
  Shipped: "brand",
  Delivered: "success",
  Cancelled: "neutral",
  Returned: "danger",
};

export function OrderStatus({ status, late }: { status: Status; late?: boolean }) {
  const t = useTranslations("dashboard.orders");
  return (
    <span className="flex flex-wrap gap-1.5">
      <Badge tone={statusTones[status]}>{t(`statuses.${status}`)}</Badge>
      {late && <Badge tone="danger">{t("late")}</Badge>}
    </span>
  );
}

export function useColumns(): Column<OrderRow>[] {
  const t = useTranslations("dashboard.orders");
  const { lang } = useLocale();

  return [
    {
      id: "number",
      header: t("number"),
      cell: ({ id, number }) => (
        <Link
          href={`/${lang}/orders/${id}`}
          className="font-semibold text-ink-heading hover:underline"
        >
          <bdi dir="ltr" className="whitespace-nowrap">
            {number}
          </bdi>
        </Link>
      ),
    },
    {
      id: "status",
      header: t("status"),
      cell: ({ status, isLate }) => <OrderStatus status={status} late={isLate} />,
    },
    {
      id: "customer",
      header: t("customer"),
      cell: ({ customerName, recipientName, recipientPhone, customer }) => (
        <div className="grid gap-0.5">
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <bdi>{customerName ?? recipientName ?? t("deletedCustomer")}</bdi>
            {customer?.isBlocked && <BlockedBadge />}
          </span>
          {recipientPhone && (
            <bdi dir="ltr" className="justify-self-start text-caption text-ink-muted">
              {recipientPhone}
            </bdi>
          )}
        </div>
      ),
    },
    {
      id: "governorate",
      header: t("governorate"),
      cell: (row) => <bdi>{lang === "ar" ? row.governorateNameAr : row.governorateNameEn}</bdi>,
    },
    {
      id: "placed",
      header: t("placedAt"),
      cell: ({ placedAt }) => (
        <time dateTime={placedAt}>
          {formatShortDate(placedAt, lang)} {formatTime(placedAt, lang)}
        </time>
      ),
    },
    {
      id: "total",
      header: t("total"),
      cell: ({ total }) => <Price amount={total} size="sm" className="whitespace-nowrap" />,
    },
  ];
}
