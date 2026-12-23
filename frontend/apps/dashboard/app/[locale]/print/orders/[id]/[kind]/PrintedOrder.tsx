"use client";

import { type components, useApi } from "@dar-khadija/api-client";
import { formatDate, formatMoney, formatNumber } from "@dar-khadija/i18n";
import { Alert, Skeleton } from "@dar-khadija/ui";
import logo from "@dar-khadija/ui/brand/logo-mark-transparent.png";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { LoadError } from "@/components/PageGuard";
import { usePermissions } from "@/lib/auth/use-permissions";
import { errorCode } from "@/lib/use-error-text";

type Order = components["schemas"]["PrintableOrder"];

type Kind = "invoice" | "slip";

export function PrintedOrder({ id, kind }: { id: number; kind: Kind }) {
  const t = useTranslations("dashboard");
  const { admin, can, isError, retry } = usePermissions();
  return (
    <main
      lang="ar"
      dir="rtl"
      data-theme="light"
      data-paper={kind}
      className={`order-print mx-auto min-h-dvh bg-surface px-5 py-6 text-ink print:min-h-0 print:max-w-none print:p-0 ${kind === "slip" ? "max-w-105" : "max-w-200"}`}
    >
      {admin ? (
        can("orders.read") ? (
          <OrderPaper id={id} kind={kind} />
        ) : (
          <h1 className="font-display text-heading-3">{t("noAccess.title")}</h1>
        )
      ) : isError ? (
        <LoadError onRetry={retry} />
      ) : (
        <Skeleton className="h-60" />
      )}
    </main>
  );
}

function OrderPaper({ id, kind }: { id: number; kind: Kind }) {
  const t = useTranslations("dashboard.orders");
  const paper = useApi().useQuery("get", "/api/v1/admin/orders/{id}/print", {
    params: { path: { id } },
  });
  if (paper.isError) {
    return errorCode(paper.error) === "ORDER_NOT_FOUND" ? (
      <Alert tone="warning">{t("notFound")}</Alert>
    ) : (
      <LoadError onRetry={() => void paper.refetch()} />
    );
  }
  if (!paper.data) return <Skeleton className="h-60" />;
  return <PrintSheet order={paper.data.order} qr={paper.data.qrCode} kind={kind} />;
}

function PrintSheet({ order, qr, kind }: { order: Order; qr: string; kind: Kind }) {
  const t = useTranslations("dashboard.orders");
  const slip = kind === "slip";
  const assets = useRef<HTMLDivElement>(null);
  const didPrint = useRef(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    const images = Array.from(assets.current?.querySelectorAll("img") ?? []);
    Promise.all([document.fonts?.ready, ...images.map((image) => image.decode())])
      .then(() => {
        if (!active || didPrint.current) return;
        didPrint.current = true;
        window.print();
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [qr]);

  const money = (amount: number) => formatMoney(amount, "ar");
  const { customer, delivery } = order;
  const address =
    delivery &&
    [
      delivery.governorateNameAr,
      delivery.city,
      delivery.area,
      delivery.street,
      delivery.building,
      delivery.floor,
      delivery.apartment,
      delivery.landmark,
    ].filter(Boolean);
  const items = slip
    ? order.items.filter((item) => order.status !== "Cancelled" && !item.returnedAt)
    : order.items;

  return (
    <div className="grid gap-4 text-body-sm">
      <div
        ref={assets}
        className="print-keep-together grid grid-cols-[auto_1fr_auto] items-center gap-3 border-b border-line pb-3"
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- the print dialog waits for this exact image to decode */}
        <img
          src={logo.src}
          width={52}
          height={52}
          alt="دار خديجة"
          className="size-13 object-contain"
        />
        <div className="grid gap-1">
          <h1 className={`font-display text-ink-heading ${slip ? "text-title" : "text-heading-3"}`}>
            {t(slip ? "packingSlip" : "invoiceTitle")}
          </h1>
          <bdi dir="ltr" className="font-semibold">
            {order.number}
          </bdi>
          <span>{t(`statuses.${order.status}`)}</span>
          {!slip && <time dateTime={order.placedAt}>{formatDate(order.placedAt, "ar")}</time>}
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element -- the API generates these PNG bytes */}
        <img src={qr} width={58} height={58} alt={t("orderQr")} className="size-14.5" />
      </div>
      {failed && (
        <div className="print:hidden">
          <LoadError onRetry={() => window.location.reload()} />
        </div>
      )}
      <div className="print-keep-together grid gap-2">
        {!slip && (
          <p className="flex flex-wrap gap-x-3">
            <strong>{t("customer")}</strong>
            <bdi>{customer?.name || t("deletedCustomer")}</bdi>
            {customer?.phone && <bdi dir="ltr">{customer.phone}</bdi>}
          </p>
        )}
        {delivery?.recipientName && (
          <p className="flex flex-wrap gap-x-3">
            <strong>{t("recipient")}</strong>
            <bdi>{delivery.recipientName}</bdi>
            {delivery.recipientPhone && <bdi dir="ltr">{delivery.recipientPhone}</bdi>}
            {delivery.extraPhone && <bdi dir="ltr">{delivery.extraPhone}</bdi>}
          </p>
        )}
        {address && (
          <p className="flex flex-wrap gap-x-2">
            {address.map((part, index) => (
              <bdi key={index}>{part}</bdi>
            ))}
          </p>
        )}
      </div>
      <table className="w-full text-start">
        <thead className="border-y border-line">
          <tr>
            <th scope="col" className="py-1.5 text-start">
              {t("items")}
            </th>
            <th scope="col" className="px-2 text-start">
              {t("quantity")}
            </th>
            {!slip && (
              <th scope="col" className="px-2 text-start">
                {t("unitPrice")}
              </th>
            )}
            {!slip && (
              <th scope="col" className="text-end">
                {t("total")}
              </th>
            )}
          </tr>
        </thead>
        <tbody>
          {items.map((item) => (
            <tr key={item.id} className="border-b border-line">
              <td className="py-1.5">
                <bdi className="font-semibold">{item.productNameAr}</bdi>
                <div className="flex flex-wrap items-baseline gap-x-2 text-caption">
                  <bdi dir="ltr">{item.sku}</bdi>
                  {item.colorNameAr && <bdi>{item.colorNameAr}</bdi>}
                  {item.sizeCode && <bdi dir="ltr">{item.sizeCode}</bdi>}
                  {item.returnedAt && <span>{t("returnedLine")}</span>}
                </div>
              </td>
              <td className="px-2">{formatNumber(item.quantity, "ar")}</td>
              {!slip && (
                <td className="px-2">
                  <bdi>{money(item.unitPrice)}</bdi>
                </td>
              )}
              {!slip && (
                <td className="text-end">
                  <bdi>{money(item.lineTotal)}</bdi>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
      <dl className="print-keep-together grid gap-1 tabular-nums">
        {!slip &&
          [
            [t("subtotal"), order.subtotal],
            [t("shipping"), order.shippingFee],
            [t("total"), order.total],
          ].map(([label, amount]) => (
            <div key={label} className="flex justify-between gap-2">
              <dt>{label}</dt>
              <dd>
                <bdi>{money(Number(amount))}</bdi>
              </dd>
            </div>
          ))}
        <div className="mt-1 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2 font-semibold">
          <dt>{t("amountToCollect")}</dt>
          <dd className={slip ? "text-price-lg" : "text-title"}>
            <bdi>{money(order.amountToCollect)}</bdi>
          </dd>
        </div>
      </dl>
    </div>
  );
}
