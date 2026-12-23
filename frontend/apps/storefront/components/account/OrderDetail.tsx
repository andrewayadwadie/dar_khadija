"use client";

import { ApiError } from "@dar-khadija/api-client";
import { formatDate, formatTime, type Locale, Phone } from "@dar-khadija/i18n";
import {
  Alert,
  Button,
  CartItem,
  OrderSummary,
  type OrderSummaryProps,
  Skeleton,
  Timeline,
  Toast,
  useLocale,
  whatsAppLink,
} from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { type Order, type OrderStatus, useKeepOrder, useOrder } from "@/lib/orders/useOrders";
import { EmptyState } from "../EmptyState";
import { isRefusal } from "../login/useRefusalText";
import { storedImageOptions } from "../StoredImage";
import { AccountCard } from "./AccountCard";
import { AddressLines } from "./AddressLines";
import { CancelOrder } from "./CancelOrder";
import { OrderStatusBadge } from "./OrderStatusBadge";

const way: OrderStatus[] = ["Pending", "Confirmed", "Preparing", "Shipped", "Delivered"];

/** Everything on the page of one of her orders (011, US2). */
export function OrderDetail({
  locale,
  number,
  whatsApp,
}: {
  locale: Locale;
  number: string;
  /** Without it there is no link to WhatsApp. */
  whatsApp: string | null;
}) {
  const t = useTranslations("storefront.account.orders");
  const account = useTranslations("storefront.account");
  const order = useOrder(locale, number);
  const keep = useKeepOrder(locale, number);
  const [notice, setNotice] = useState<"done" | "tooLate">();
  const [isToastOpen, setToastOpen] = useState(false);

  if (isRefusal(order.error, "ORDER_NOT_FOUND"))
    return (
      <EmptyState icon="bag" title={t("order.gone")} lead={t("order.goneLead")}>
        <Button href={`/${locale}/account/orders`}>{t("order.all")}</Button>
      </EmptyState>
    );
  if (!order.data) {
    // After a 401 she is already on her way to the sign-in.
    if (!order.error || (order.error instanceof ApiError && order.error.status === 401))
      return <Placeholder loading={t("order.loading")} />;
    return (
      <>
        <Alert tone="danger">{t("order.failed")}</Alert>
        <Button
          variant="outline"
          className="justify-self-start"
          onClick={() => void order.refetch()}
        >
          {account("retry")}
        </Button>
      </>
    );
  }

  const { status, canCancel, delivery, items, note, placedAt } = order.data;
  return (
    <div className="grid grid-cols-1 gap-6">
      {/* What she pressed to cancel is gone afterwards, so the title takes the focus. */}
      <AccountCard title={t("order.progress")} step={notice}>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <OrderStatusBadge status={status} />
          <span className="text-body-sm text-ink-muted">
            {t("placed", { date: formatDate(placedAt, locale) })}
          </span>
        </div>
        {notice === "tooLate" && <Alert tone="warning">{t("cancel.tooLate")}</Alert>}
        <Progress order={order.data} locale={locale} />
        {canCancel ? (
          <CancelOrder
            locale={locale}
            number={number}
            onCancelled={(answer) => {
              void keep(answer).then(() => {
                setNotice("done");
                setToastOpen(true);
              });
            }}
            onTooLate={async () => {
              const { isSuccess } = await order.refetch();
              if (isSuccess) setNotice("tooLate");
            }}
          />
        ) : (
          whatsApp && (
            <Button
              variant="outline"
              className="justify-self-start"
              iconStart="whatsapp"
              href={whatsAppLink(whatsApp, t("order.whatsAppText", { number }))}
            >
              {t("order.whatsApp")}
            </Button>
          )
        )}
      </AccountCard>
      <AccountCard title={t("order.pieces")}>
        <ul className="-my-4">
          {items.map((item) => (
            <li key={item.variantId} className="last:*:border-b-0">
              <CartItem
                name={item.name}
                variant={
                  [item.color, item.size].filter(Boolean).join(locale === "ar" ? "، " : ", ") ||
                  undefined
                }
                image={item.imageUrl ?? undefined}
                {...storedImageOptions}
                price={item.unitPrice}
                quantity={item.quantity}
                note={item.returned ? t("order.returned") : undefined}
                locale={locale}
                readOnly
              />
            </li>
          ))}
        </ul>
      </AccountCard>
      <AccountCard title={t("order.delivery")}>
        <div className="grid gap-1 text-body break-words text-ink">
          {delivery.recipientName && (
            <p className="font-semibold">
              <bdi>{delivery.recipientName}</bdi>
            </p>
          )}
          {delivery.recipientPhone && (
            <p>
              <Phone>{delivery.recipientPhone}</Phone>
            </p>
          )}
          <AddressLines address={delivery} />
        </div>
        {note && (
          <div className="grid gap-1 border-t border-line pt-5">
            <h3 className="font-semibold text-ink">{t("order.note")}</h3>
            <p className="break-words whitespace-pre-line text-ink">
              <bdi>{note}</bdi>
            </p>
          </div>
        )}
      </AccountCard>
      <Totals order={order.data} locale={locale} />
      <Toast tone="success" open={isToastOpen} onClose={() => setToastOpen(false)}>
        {t("cancel.done")}
      </Toast>
    </div>
  );
}

/** Each status with its time, then those that usually follow. An order that ended early shows none to come. */
function Progress({ order: { status, timeline }, locale }: { order: Order; locale: Locale }) {
  const t = useTranslations("storefront.account.orders");
  const isStopped = status === "Cancelled" || status === "Returned";
  const happened = timeline.map((step) => ({
    id: step.status,
    label: t(`statuses.${step.status}`),
    time: (
      <time dateTime={step.at}>
        {[formatDate(step.at, locale), formatTime(step.at, locale)].join(
          locale === "ar" ? "، " : ", ",
        )}
      </time>
    ),
  }));
  const toCome = isStopped
    ? []
    : way
        .slice(way.indexOf(status) + 1)
        .map((next) => ({ id: next, label: t(`statuses.${next}`) }));

  return (
    <Timeline
      label={t("order.progress")}
      steps={[...happened, ...toCome]}
      stopped={isStopped}
      locale={locale}
    />
  );
}

/** As the server worked them out. What came back is the difference between the order and what is collected. */
function Totals({ order, locale }: { order: Order; locale: Locale }) {
  const t = useTranslations("storefront.account.orders.order");
  const { money } = useLocale(locale);
  const { status, subtotal, shippingFee, total, amountToCollect } = order;
  const isNothingToPay = status === "Cancelled" || status === "Returned";
  const returned = isNothingToPay ? 0 : total - amountToCollect;
  const lines: OrderSummaryProps["lines"] = [
    { label: t("subtotal"), value: subtotal },
    shippingFee === 0
      ? { label: t("shipping"), value: t("free"), tone: "success" }
      : { label: t("shipping"), value: shippingFee },
  ];
  if (returned > 0) lines.push({ label: t("returnedPieces"), value: -returned, tone: "discount" });

  return (
    <OrderSummary
      title={t("totals")}
      lines={lines}
      total={returned > 0 ? amountToCollect : total}
      totalLabel={returned > 0 ? t("afterReturn") : undefined}
      note={
        isNothingToPay
          ? t("nothingToPay")
          : status === "Delivered"
            ? undefined
            : t("pay", { amount: money(amountToCollect) })
      }
      locale={locale}
    />
  );
}

function Placeholder({ loading }: { loading: string }) {
  return (
    <div className="grid grid-cols-1 gap-6">
      <p role="status" className="sr-only">
        {loading}
      </p>
      <Skeleton className="h-110" />
      <Skeleton className="h-60" />
      <Skeleton className="h-52" />
      <Skeleton className="h-60" />
    </div>
  );
}
