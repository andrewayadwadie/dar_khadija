"use client";

import type { components } from "@dar-khadija/api-client";
import { formatShortDate } from "@dar-khadija/i18n";
import { Badge, type BadgeProps, useLocale } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import { CopyButton } from "@/components/CopyButton";
import type { Column } from "@/components/DataTable";
import type { CouponStatus } from "./filters";

export type CouponRow = components["schemas"]["CouponRow"];

const statusTones: Record<CouponStatus, BadgeProps["tone"]> = {
  Active: "success",
  Scheduled: "brand",
  Exhausted: "warning",
  Expired: "neutral",
  Disabled: "neutral",
  Archived: "neutral",
};

/** "20% up to 300 EGP", "150 EGP" or "Free shipping". */
export function useDiscountText() {
  const t = useTranslations("dashboard.coupons");
  const { num, money } = useLocale();

  return ({ type, value, maxDiscount }: Pick<CouponRow, "type" | "value" | "maxDiscount">) => {
    if (type === "FreeShipping" || value === null) return t("types.FreeShipping");
    if (type === "FixedAmount") return money(value);
    return maxDiscount === null
      ? t("percent", { value: num(value) })
      : t("percentUpTo", { value: num(value), amount: money(maxDiscount) });
  };
}

export function useColumns(): Column<CouponRow>[] {
  const t = useTranslations("dashboard.coupons");
  const { lang, num } = useLocale();
  const discountOf = useDiscountText();

  return [
    {
      id: "code",
      header: t("columns.code"),
      cell: ({ code, codePrefix, codesCount }) =>
        code ? (
          <div className="flex items-center gap-2">
            <bdi dir="ltr" className="font-semibold whitespace-nowrap text-ink-heading">
              {code}
            </bdi>
            <CopyButton text={code} label={t("copyCode", { code })} iconOnly />
          </div>
        ) : (
          <div className="grid justify-items-start gap-0.5">
            <bdi dir="ltr" className="font-semibold whitespace-nowrap text-ink-heading">
              {codePrefix}-…
            </bdi>
            <span className="text-caption text-ink-muted">
              {t("codes", { count: codesCount, shown: num(codesCount) })}
            </span>
          </div>
        ),
    },
    {
      id: "name",
      header: t("columns.name"),
      cell: ({ name }) => <bdi className="line-clamp-2 min-w-40">{name}</bdi>,
    },
    {
      id: "discount",
      header: t("columns.discount"),
      cell: (coupon) => <span className="whitespace-nowrap">{discountOf(coupon)}</span>,
    },
    {
      id: "status",
      header: t("columns.status"),
      cell: ({ status }) => <Badge tone={statusTones[status]}>{t(`statuses.${status}`)}</Badge>,
    },
    {
      id: "validity",
      header: t("columns.validity"),
      cell: ({ startsAt, endsAt }) => {
        const from = formatShortDate(startsAt, lang);
        return endsAt ? (
          <span className="whitespace-nowrap">
            {t("between", { from, to: formatShortDate(endsAt, lang) })}
          </span>
        ) : (
          <div className="grid gap-0.5 whitespace-nowrap">
            <span>{t("since", { from })}</span>
            <span className="text-caption text-ink-muted">{t("noEnd")}</span>
          </div>
        );
      },
    },
    {
      id: "uses",
      header: t("columns.uses"),
      cell: ({ uses, usageLimit }) =>
        usageLimit === null ? (
          <div className="grid gap-0.5 whitespace-nowrap">
            <span>{num(uses)}</span>
            <span className="text-caption text-ink-muted">{t("noLimit")}</span>
          </div>
        ) : (
          <span className="whitespace-nowrap">
            {t("usesOf", { uses: num(uses), limit: num(usageLimit) })}
          </span>
        ),
    },
  ];
}
