"use client";

import type { components } from "@dar-khadija/api-client";
import { cairoDay } from "@dar-khadija/i18n";
import { type StatChange, StatTile, type StatTileProps, useLocale } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { LoadError } from "@/components/PageGuard";
import { usePeriod } from "@/components/PeriodPicker";
import { useOverviewOrders, useOverviewSales } from "./queries";

type Schemas = components["schemas"];

/** What the change against the period before is called, with its sign and in words. */
function useChange() {
  const t = useTranslations("dashboard.overview");
  const { num } = useLocale();
  const before = t(`before.${usePeriod().period}`);

  const change = (
    difference: number,
    write: (difference: number, options?: Intl.NumberFormatOptions) => string,
  ): StatChange =>
    difference === 0
      ? { trend: "none", text: t("same", { before }) }
      : {
          trend: difference > 0 ? "up" : "down",
          text: t("change", { difference: write(difference, { signDisplay: "always" }), before }),
          spoken: t(difference > 0 ? "rise" : "fall", {
            difference: write(Math.abs(difference)),
            before,
          }),
        };

  return {
    /** In numbers: a percentage of a few orders says little. */
    ofCount: ({ value, previous }: Schemas["CountFigure"]) => change(value - previous, num),
    /** In percent. From nothing there is none. */
    ofAmount: (value: number, previous: number | null): StatChange => {
      if (!previous) return { trend: "none", text: t("nothingBefore") };
      // As exact as it is shown, so that it never says "up 0%".
      const share = Math.round((value / previous - 1) * 1000) / 1000;
      const maximumFractionDigits = Math.abs(share) < 0.01 ? 1 : 0;
      return change(share, (difference, options) =>
        num(difference, { style: "percent", maximumFractionDigits, ...options }),
      );
    },
  };
}

function PlacedTile({ placed }: { placed?: Schemas["CountFigure"] }) {
  const t = useTranslations("dashboard.overview");
  const { num } = useLocale();
  const { ofCount } = useChange();

  return (
    <StatTile
      label={t("placed")}
      value={placed && num(placed.value)}
      change={placed ? ofCount(placed) : "pending"}
    />
  );
}

/** Tiles side by side, under them what goes for all, and what could not be loaded. */
function Tiles({
  children,
  isComparedUntilNow,
  failed,
}: {
  children: ReactNode;
  /** Undefined until the API has said so. */
  isComparedUntilNow?: boolean;
  failed: { refetch: () => unknown }[];
}) {
  const t = useTranslations("dashboard.overview");
  const { period, to } = usePeriod();
  // For today the words of each tile already say "at this time".
  const isExplained = period === "Today";
  // What the API will say of a period that ends today: a line that came later would push away the cards below.
  const endsToday = period !== "Custom" || to === cairoDay(new Date());

  return (
    <section aria-label={t("figures")} className="grid gap-3">
      <dl className="grid gap-4 empty:hidden sm:grid-cols-2 xl:grid-cols-5">{children}</dl>
      {(isComparedUntilNow ?? endsToday) && !isExplained && (
        <p className="text-body-sm text-ink-muted">{t("comparedUntilNow")}</p>
      )}
      {failed.length > 0 && (
        <LoadError onRetry={() => failed.forEach((query) => void query.refetch())} />
      )}
    </section>
  );
}

/** For order staff: how many orders came. */
export function OrdersFigure() {
  const orders = useOverviewOrders();
  const { data } = orders;

  return (
    <Tiles
      isComparedUntilNow={!orders.isLoadingError && data?.isComparedUntilNow}
      failed={orders.isLoadingError ? [orders] : []}
    >
      {!orders.isLoadingError && <PlacedTile placed={data?.placed} />}
    </Tiles>
  );
}

/** The five figures of the period. They come from two questions, and one may fail alone. */
export function Figures() {
  const t = useTranslations("dashboard");
  const { num, money } = useLocale();
  const { ofCount, ofAmount } = useChange();
  const orders = useOverviewOrders();
  const sales = useOverviewSales();
  const { data } = sales;
  const failed = [sales, orders].filter(({ isLoadingError }) => isLoadingError);

  const tile = (props: StatTileProps, change?: () => StatChange | undefined) =>
    !sales.isLoadingError && (
      <StatTile {...props} change={data ? change?.() : change && "pending"} />
    );

  return (
    <Tiles
      isComparedUntilNow={failed.length < 2 && (data ?? orders.data)?.isComparedUntilNow}
      failed={failed}
    >
      {tile(
        {
          label: t("overview.delivered"),
          value: data && money(data.delivered.value),
          note: t("coupons.report.revenueNote"),
        },
        () => data && ofAmount(data.delivered.value, data.delivered.previous),
      )}
      {tile({
        label: t("overview.expected"),
        value: data && money(data.expected),
        note: t("overview.expectedNote"),
      })}
      {!orders.isLoadingError && <PlacedTile placed={orders.data?.placed} />}
      {tile(
        {
          label: t("coupons.report.averageOrder"),
          value: data && averageText(data.averageOrder.value),
          note: t("overview.averageNote"),
        },
        () =>
          data && data.averageOrder.value !== null
            ? ofAmount(data.averageOrder.value, data.averageOrder.previous)
            : undefined,
      )}
      {tile(
        { label: t("overview.newCustomers"), value: data && num(data.newCustomers.value) },
        () => data && ofCount(data.newCustomers),
      )}
    </Tiles>
  );

  /** Without an order there is no average, which is not the same as 0. */
  function averageText(value: number | null) {
    return value === null ? t("common.none") : money(value);
  }
}
