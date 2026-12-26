"use client";

import { formatDate, Phone } from "@dar-khadija/i18n";
import { Badge, Price, useLocale } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import Link from "next/link";
import type { Column } from "@/components/DataTable";
import type { CustomerRow } from "./customers";

/** Beside the name of a blocked customer, in every list and on her orders. */
export function BlockedBadge() {
  const t = useTranslations("dashboard.customers");
  return <Badge tone="danger">{t("blocked")}</Badge>;
}

type Found = Pick<CustomerRow, "id" | "name" | "phone" | "isBlocked">;

/** Who she is: all that the search of order staff shows. */
export function useContactColumns(): Column<Found>[] {
  const t = useTranslations("dashboard.customers.columns");
  const { lang } = useLocale();

  return [
    {
      id: "name",
      header: t("name"),
      cell: ({ id, name, isBlocked }) => (
        <div className="flex min-w-40 flex-wrap items-center gap-x-3 gap-y-1">
          <Link
            href={`/${lang}/customers/${id}`}
            className="rounded-xs font-semibold wrap-anywhere text-ink-heading hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            <bdi>{name}</bdi>
          </Link>
          {isBlocked && <BlockedBadge />}
        </div>
      ),
    },
    {
      id: "phone",
      header: t("phone"),
      cell: ({ phone }) => <Phone>{phone}</Phone>,
      className: "whitespace-nowrap",
    },
  ];
}

export function useColumns(): Column<CustomerRow>[] {
  const t = useTranslations("dashboard");
  const { lang, num } = useLocale();
  const day = (moment: string) => <time dateTime={moment}>{formatDate(moment, lang)}</time>;

  return [
    ...useContactColumns(),
    {
      id: "orders",
      header: t("customers.columns.orders"),
      cell: ({ orders }) => num(orders),
      className: "tabular-nums",
    },
    {
      id: "totalSpent",
      header: t("customers.columns.totalSpent"),
      cell: ({ totalSpent }) => <Price amount={totalSpent} size="sm" />,
      className: "whitespace-nowrap",
    },
    {
      id: "lastOrder",
      header: t("customers.columns.lastOrder"),
      cell: ({ lastOrderAt }) => (lastOrderAt ? day(lastOrderAt) : t("common.none")),
      className: "whitespace-nowrap",
    },
    {
      id: "registered",
      header: t("customers.columns.registered"),
      cell: ({ registeredAt }) => day(registeredAt),
      className: "whitespace-nowrap",
    },
  ];
}
