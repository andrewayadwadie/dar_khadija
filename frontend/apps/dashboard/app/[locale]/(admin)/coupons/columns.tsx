"use client";

import { useApi } from "@dar-khadija/api-client";
import { formatShortDate } from "@dar-khadija/i18n";
import {
  Badge,
  type BadgeProps,
  Icon,
  Menu,
  type MenuItem,
  Switch,
  useLocale,
} from "@dar-khadija/ui";
import { EllipsisVertical } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { useState } from "react";
import { CopyButton } from "@/components/CopyButton";
import type { Column } from "@/components/DataTable";
import { useToast } from "@/components/ToastProvider";
import { useErrorText } from "@/lib/use-error-text";
import { type CouponRow, useRefreshCoupons } from "./coupons";
import type { CouponStatus } from "./filters";

const statusTones: Record<CouponStatus, BadgeProps["tone"]> = {
  Active: "success",
  Scheduled: "brand",
  Exhausted: "warning",
  Expired: "neutral",
  Disabled: "neutral",
  Archived: "neutral",
};

export function CouponStatusBadge({ status }: { status: CouponStatus }) {
  const t = useTranslations("dashboard.coupons");
  return <Badge tone={statusTones[status]}>{t(`statuses.${status}`)}</Badge>;
}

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

export function useColumns({
  onDelete,
}: {
  onDelete: (coupon: CouponRow) => void;
}): Column<CouponRow>[] {
  const t = useTranslations("dashboard.coupons");
  const { lang, num, money } = useLocale();
  const discountOf = useDiscountText();

  return [
    {
      id: "coupon",
      header: t("columns.coupon"),
      cell: ({ id, name, code, codePrefix, codesCount }) => (
        <div className="grid min-w-44 justify-items-start gap-0.5">
          {code ? (
            <div className="flex items-center gap-2">
              <bdi dir="ltr" className="font-semibold whitespace-nowrap text-ink-heading">
                {code}
              </bdi>
              <CopyButton text={code} label={t("copyCode", { code })} iconOnly />
            </div>
          ) : (
            <bdi dir="ltr" className="font-semibold whitespace-nowrap text-ink-heading">
              {codePrefix}-…
            </bdi>
          )}
          <Link
            href={`/${lang}/coupons/${id}`}
            className="line-clamp-2 text-ink-heading hover:underline"
          >
            <bdi>{name}</bdi>
          </Link>
          {!code && (
            <span className="text-caption text-ink-muted">
              {t("codes", { count: codesCount, shown: num(codesCount) })}
            </span>
          )}
        </div>
      ),
    },
    {
      id: "discount",
      header: t("columns.discount"),
      cell: (coupon) => (
        // On a narrow table the words go on two even lines, so the switch stays in sight.
        <span className="block min-w-22 text-balance">{discountOf(coupon)}</span>
      ),
    },
    {
      id: "status",
      header: t("columns.status"),
      cell: ({ status }) => <CouponStatusBadge status={status} />,
    },
    {
      id: "validity",
      header: t("columns.validity"),
      cell: ({ startsAt, endsAt }) => {
        const from = formatShortDate(startsAt, lang);
        return endsAt ? (
          <span className="block min-w-28 text-balance">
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
      cell: ({ uses, usageLimit, codePrefix, codesCount }) => {
        // Each code of a batch works once.
        const limit = codePrefix === null ? usageLimit : codesCount;
        return limit === null ? (
          <div className="grid gap-0.5 whitespace-nowrap">
            <span>{num(uses)}</span>
            <span className="text-caption text-ink-muted">{t("noLimit")}</span>
          </div>
        ) : (
          <span className="whitespace-nowrap">
            {t("usesOf", { uses: num(uses), limit: num(limit) })}
          </span>
        );
      },
    },
    {
      id: "given",
      header: t("columns.given"),
      cell: ({ discountTotal }) => (
        <span className="whitespace-nowrap tabular-nums">{money(discountTotal)}</span>
      ),
    },
    {
      id: "revenue",
      header: t("columns.revenue"),
      cell: ({ revenue }) => (
        <span className="whitespace-nowrap tabular-nums">{money(revenue)}</span>
      ),
    },
    {
      id: "active",
      header: t("columns.active"),
      cell: (coupon) => coupon.status !== "Archived" && <ActiveSwitch coupon={coupon} />,
    },
    {
      id: "actions",
      header: <span className="sr-only">{t("columns.actions")}</span>,
      cell: (coupon) => <Actions coupon={coupon} onDelete={onDelete} />,
    },
  ];
}

/** On and off from the row. It shows what she chose until the list is read again, also after a refusal. */
function ActiveSwitch({ coupon: { id, name, isActive, version } }: { coupon: CouponRow }) {
  const t = useTranslations("dashboard.coupons");
  const toast = useToast();
  const errorText = useErrorText();
  const refresh = useRefreshCoupons();
  const [chosen, setChosen] = useState<boolean | null>(null);
  const change = useApi().useMutation("patch", "/api/v1/admin/coupons/{id}/active", {
    onSuccess: (_, { body }) =>
      toast("success", t(body.isActive ? "activated" : "deactivated", { name })),
    onError: (error) => toast("danger", errorText(error)),
    // The change is not over before the list shows it. A colleague who was faster shows here too.
    onSettled: async () => {
      await refresh();
      setChosen(null);
    },
  });

  return (
    <Switch
      label={<span className="sr-only">{t("activeLabel", { name })}</span>}
      checked={chosen ?? isActive}
      // Not "disabled" while saving: the switch would lose the focus.
      aria-disabled={chosen !== null || undefined}
      onChange={(event) => {
        if (chosen !== null) return;
        setChosen(event.target.checked);
        change.mutate({
          params: { path: { id } },
          body: { isActive: event.target.checked, version },
        });
      }}
    />
  );
}

function Actions({
  coupon,
  onDelete,
}: {
  coupon: CouponRow;
  onDelete: (coupon: CouponRow) => void;
}) {
  const t = useTranslations("dashboard.coupons");
  const { lang } = useLocale();
  const { id, name, status } = coupon;
  const isArchived = status === "Archived";
  const own = `/${lang}/coupons/${id}`;
  const items: MenuItem[] = [
    { label: t(isArchived ? "view" : "edit"), href: own },
    { label: t("duplicate"), href: `/${lang}/coupons/new?from=${id}` },
    { label: t("reportLink"), href: `${own}/report` },
  ];
  if (!isArchived)
    items.push({ label: t("remove.menu"), tone: "danger", onSelect: () => onDelete(coupon) });

  return (
    <div className="flex justify-end">
      <Menu
        label={t("more", { name })}
        trigger={<Icon name={EllipsisVertical} size={18} />}
        className="grid size-9 place-items-center rounded-full border-[1.5px] border-line-strong text-ink hover:bg-surface-sunken"
        items={items}
      />
    </div>
  );
}
