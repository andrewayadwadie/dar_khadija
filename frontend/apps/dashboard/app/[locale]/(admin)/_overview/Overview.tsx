"use client";

import { formatFullDate, formatTime } from "@dar-khadija/i18n";
import { Alert, Button, Skeleton, useLocale } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { LoadError } from "@/components/PageGuard";
import { PageHeader } from "@/components/PageHeader";
import { PeriodPicker } from "@/components/PeriodPicker";
import { usePermissions } from "@/lib/auth/use-permissions";
import { toCairoInput } from "@/lib/cairo-time";
import { useSettled } from "@/lib/use-settled";
import { BrandEmailWarning, useStoreSettings } from "../BrandEmailWarning";
import { useMessageCounts } from "../messages/messages";
import { Attention, LateOrders } from "./Attention";
import { Figures, OrdersFigure } from "./Figures";
import { useFreshFigures, useOverviewOrders, useOverviewSales } from "./queries";
import { LowStock } from "./LowStock";
import { SalesChart } from "./SalesChart";
import { StatusStrip } from "./StatusStrip";
import { TopLists } from "./TopLists";

/**
 * How the shop does and what needs a hand. Order staff see the orders alone. They may also read the
 * products and the messages, so the permission for the whole overview decides here, not that of each card.
 */
export function Overview() {
  const { admin, isError, retry, can } = usePermissions();
  if (!admin) return isError ? <LoadError onRetry={retry} /> : <Loading />;
  return can("overview.full") ? (
    <Everything name={admin.fullName} />
  ) : (
    <OrdersOnly name={admin.fullName} />
  );
}

function Everything({ name }: { name: string }) {
  const sales = useOverviewSales();
  const settings = useStoreSettings();
  const messages = useMessageCounts();
  useFreshFigures(sales.dataUpdatedAt);

  // The warnings stand above everything. The page waits for them once, or they would push it down.
  const areWarningsKnown = useSettled(settings, messages);
  if (!areWarningsKnown) return <Loading />;

  return (
    <>
      <Welcome name={name} />
      <BrandEmailWarning />
      {messages.data?.emailsFail && <EmailsFail />}
      <OfPeriod takenAt={sales.data?.takenAt}>
        <Figures />
      </OfPeriod>
      <StatusStrip />
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <SalesChart />
        <LowStock />
      </div>
      <TopLists />
      <Attention />
    </>
  );
}

function OrdersOnly({ name }: { name: string }) {
  const orders = useOverviewOrders();
  useFreshFigures(orders.dataUpdatedAt);

  return (
    <>
      <Welcome name={name} />
      <OfPeriod takenAt={orders.data?.takenAt}>
        <OrdersFigure />
      </OfPeriod>
      <StatusStrip />
      <LateOrders />
    </>
  );
}

function Welcome({ name }: { name: string }) {
  const t = useTranslations("dashboard.overview");
  const { lang } = useLocale();
  const now = new Date();
  const isMorning = Number(toCairoInput(now).slice(11, 13)) < 12;
  const [firstName = name] = name.trim().split(/\s+/);

  return (
    <PageHeader
      title={t(isMorning ? "morning" : "evening", { name: firstName })}
      lead={formatFullDate(now, lang)}
    />
  );
}

/** The period she chooses, when its figures were taken, and the figures. */
function OfPeriod({ takenAt, children }: { takenAt?: string; children: ReactNode }) {
  const t = useTranslations("dashboard.overview");
  const { lang } = useLocale();

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <PeriodPicker />
        <p className="min-h-[1lh] text-body-sm text-ink-muted">
          {takenAt && t("updated", { time: formatTime(takenAt, lang) })}
        </p>
      </div>
      {children}
    </div>
  );
}

function EmailsFail() {
  const t = useTranslations("dashboard");
  const { lang } = useLocale();

  return (
    <Alert tone="warning" title={t("messages.emailsFail")}>
      <p>{t("messages.emailsFailLead")}</p>
      <Button href={`/${lang}/messages`} variant="secondary" size="sm" className="mt-3">
        {t("overview.openMessages")}
      </Button>
    </Alert>
  );
}

function Loading() {
  const t = useTranslations("dashboard.common");
  return (
    <div role="status" aria-label={t("loading")} className="grid gap-6">
      <div className="grid gap-2">
        <Skeleton className="h-12 w-72 max-w-full" />
        <Skeleton className="h-6 w-52 max-w-full" />
      </div>
      <Skeleton className="h-11 w-96 max-w-full rounded-pill!" />
      <Skeleton className="h-32 rounded-lg!" />
      <Skeleton className="h-40 rounded-lg!" />
    </div>
  );
}
