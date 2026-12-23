"use client";

import { ApiError, useApi } from "@dar-khadija/api-client";
import type { Locale } from "@dar-khadija/i18n";
import {
  Alert,
  Button,
  Icon,
  type IconName,
  OrderSummary,
  Skeleton,
  SuccessMark,
  useLocale,
} from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import { type ReactNode, useState } from "react";
import { inLanguage } from "@/lib/auth/useAddresses";
import { EmptyState } from "../EmptyState";
import { isRefusal } from "../login/useRefusalText";

/** The confirmation (011, US1). It reads the order itself, so a reload shows the same. */
export function OrderPlaced({ locale, number }: { locale: Locale; number: string }) {
  const t = useTranslations("storefront.checkout");
  const p = useTranslations("storefront.checkout.placed");
  const cart = useTranslations("storefront.cart");
  const { money } = useLocale(locale);
  const orders = `/${locale}/account/orders`;
  const order = useApi().useQuery("get", "/api/v1/me/orders/{number}", {
    params: { path: { number }, ...inLanguage(locale) },
  });

  if (isRefusal(order.error, "ORDER_NOT_FOUND"))
    return (
      <EmptyState icon="bag" title={p("gone")} lead={p("goneLead")}>
        <Button href={orders}>{t("tooMany.orders")}</Button>
      </EmptyState>
    );
  if (!order.data) {
    // After a 401 she is already on her way to the sign-in.
    if (!order.error || (order.error instanceof ApiError && order.error.status === 401))
      return <Placeholder loading={t("loading")} />;
    return (
      <div className="grid justify-items-start gap-4">
        <Alert tone="danger" className="w-full">
          {t("failed")}
        </Alert>
        <Button variant="outline" onClick={() => void order.refetch()}>
          {t("retry")}
        </Button>
      </div>
    );
  }

  const { subtotal, shippingFee, total, amountToCollect, delivery } = order.data;
  return (
    <div className="grid grid-cols-1 gap-6">
      <div className="grid justify-items-center gap-4 text-center">
        <SuccessMark />
        <h1 className="font-display text-heading-1 text-ink-heading">{p("title")}</h1>
        <OrderNumber number={number} />
      </div>
      <section className="grid gap-4 rounded-lg bg-surface-raised p-5 shadow-sm md:p-8">
        <h2 className="text-title-lg text-ink-heading">{p("next")}</h2>
        <ol className="grid gap-3">
          <Step icon="check">{p("confirm")}</Step>
          <Step icon="truck">{p("send", { governorate: delivery.governorate })}</Step>
          <Step icon="bag">{p("pay", { amount: money(amountToCollect) })}</Step>
        </ol>
      </section>
      <OrderSummary
        title={t("totals.title")}
        lines={[
          { label: cart("subtotal"), value: subtotal },
          shippingFee === 0
            ? { label: cart("shipping"), value: cart("shippingFree"), tone: "success" }
            : { label: cart("shipping"), value: shippingFee },
        ]}
        total={total}
        locale={locale}
      />
      <div className="flex flex-wrap justify-center gap-3">
        <Button size="lg" href={`${orders}/${number}`}>
          {p("track")}
        </Button>
        <Button size="lg" variant="ghost" href={`/${locale}/new`}>
          {p("shop")}
        </Button>
      </div>
    </div>
  );
}

function Step({ icon, children }: { icon: IconName; children: ReactNode }) {
  return (
    <li className="flex gap-3">
      <Icon name={icon} className="mt-0.5 text-ink-muted" />
      <span className="min-w-0">{children}</span>
    </li>
  );
}

/** Left to right in both languages. She may need it on the phone, so it can be copied. */
function OrderNumber({ number }: { number: string }) {
  const t = useTranslations("storefront.checkout.placed");
  const [isCopied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(number);
      setCopied(true);
    } catch {
      // Refused by the browser. The number stays on the page to be copied by hand.
    }
  }

  return (
    <div className="grid justify-items-center gap-1">
      <p className="flex flex-wrap items-center justify-center gap-x-2">
        <span className="text-ink-muted">{t("number")}</span>
        <bdi dir="ltr" className="text-title-lg font-semibold text-ink tabular-nums">
          {number}
        </bdi>
      </p>
      <Button variant="link" iconStart={isCopied ? "check" : undefined} onClick={() => void copy()}>
        {isCopied ? t("copied") : t("copy")}
      </Button>
      <span role="status" className="sr-only">
        {isCopied && t("copied")}
      </span>
    </div>
  );
}

function Placeholder({ loading }: { loading: string }) {
  return (
    <div className="grid grid-cols-1 gap-6">
      <p role="status" className="sr-only">
        {loading}
      </p>
      <div aria-hidden className="grid justify-items-center gap-4">
        <Skeleton className="size-24 rounded-full" />
        <Skeleton className="h-10 w-2/3" />
        <Skeleton className="h-14 w-1/2" />
      </div>
      <Skeleton className="h-52" />
      <Skeleton className="h-52" />
    </div>
  );
}
