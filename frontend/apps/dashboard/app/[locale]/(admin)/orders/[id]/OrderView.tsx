"use client";

import { useApi } from "@dar-khadija/api-client";
import {
  Alert,
  Badge,
  Button,
  Icon,
  Menu,
  OrderSummary,
  Price,
  Skeleton,
  TextArea,
  useLocale,
  whatsAppLink,
} from "@dar-khadija/ui";
import { useQueryClient } from "@tanstack/react-query";
import { EllipsisVertical, Printer } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { formatShortDate, formatTime } from "@dar-khadija/i18n";
import { useState } from "react";
import { Card } from "@/components/Card";
import { CopyButton } from "@/components/CopyButton";
import { OrderAddress } from "@/components/OrderAddress";
import { LoadError } from "@/components/PageGuard";
import { PageHeader } from "@/components/PageHeader";
import { useOrderAmounts } from "@/components/useOrderAmounts";
import { usePermissions } from "@/lib/auth/use-permissions";
import { useDialogState } from "@/lib/use-dialog-state";
import { errorCode } from "@/lib/use-error-text";
import { BlockedBadge } from "../../customers/columns";
import { OrderStatus } from "../columns";
import { DeliveryDrawer } from "./DeliveryDrawer";
import { type NextStatus, type Order, orderPath, orderRequest, type WriteResult } from "./order";
import { OrderMessage, MessageWarning, messageFor } from "./OrderMessage";
import { ReturnDialog } from "./ReturnDialog";
import { StatusDialog } from "./StatusDialog";
import { staleOrder, WriteError } from "./WriteError";

type Dialog = NextStatus | "return" | "delivery";

export function OrderView({ id }: { id: number }) {
  const t = useTranslations("dashboard.orders");
  const { lang } = useLocale();
  const api = useApi();
  const queryClient = useQueryClient();
  const permissions = usePermissions();
  const canWrite = permissions.can("orders.write");
  const request = orderRequest(id);
  const options = api.queryOptions("get", orderPath, request);
  const view = api.useQuery("get", orderPath, request, {
    refetchOnWindowFocus: false,
    refetchInterval: (query) =>
      query.state.data?.notifications?.some(
        ({ state }) => state === "Waiting" || state === "Sending",
      )
        ? 5000
        : false,
  });
  const dialog = useDialogState<Dialog>();
  const order: Order | undefined = view.data;

  const breadcrumbs = [{ label: t("title"), href: `/${lang}/orders` }, { label: t("order") }];
  async function reload() {
    if ((await view.refetch()).isSuccess) dialog.close();
  }

  function saved(changed: Order) {
    queryClient.setQueryData(options.queryKey, changed);
    void queryClient.invalidateQueries({ queryKey: ["get", "/api/v1/admin/orders/counts"] });
    dialog.close();
  }

  if (!order || view.isError) {
    return (
      <>
        <PageHeader title={t("order")} breadcrumbs={breadcrumbs} />
        {view.isError ? (
          errorCode(view.error) === "ORDER_NOT_FOUND" ? (
            <Alert tone="warning">{t("notFound")}</Alert>
          ) : (
            <LoadError onRetry={() => void reload()} />
          )
        ) : (
          <Skeleton className="h-72 rounded-lg!" />
        )}
      </>
    );
  }

  const next = order.allowedStatuses.find(
    (status) => status !== "Cancelled" && status !== "Pending" && status !== "Returned",
  );
  const menu = [];
  if (canWrite && order.allowedStatuses.includes("Cancelled")) {
    menu.push({
      label: t("actions.Cancelled"),
      onSelect: () => dialog.show("Cancelled"),
      tone: "danger" as const,
    });
  }
  if (
    canWrite &&
    ["Shipped", "Delivered"].includes(order.status) &&
    order.items.some(({ returnedAt }) => !returnedAt)
  ) {
    menu.push({ label: t("returnLines"), onSelect: () => dialog.show("return") });
  }

  return (
    <>
      <PageHeader
        title={t("order")}
        breadcrumbs={breadcrumbs}
        action={
          <div className="flex flex-wrap items-center gap-2">
            {canWrite && next && (
              <Button
                variant={dialog.open ? "outline" : "primary"}
                onClick={() => dialog.show(next)}
              >
                {t(`actions.${next}`)}
              </Button>
            )}
            {(["invoice", "slip"] as const).map((kind) => (
              <a
                key={kind}
                href={`/ar/print/orders/${order.id}/${kind}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-9 items-center gap-2 rounded-pill border border-line-strong px-3 text-body-sm font-semibold hover:bg-surface-sunken"
              >
                <Icon name={Printer} size={16} />
                {t(kind)}
              </a>
            ))}
            {menu.length > 0 && (
              <Menu
                label={t("actionsLabel")}
                trigger={<Icon name={EllipsisVertical} size={20} />}
                className="grid size-11 place-items-center rounded-pill border border-line-strong bg-surface-raised"
                items={menu}
              />
            )}
          </div>
        }
      />
      <div className="flex flex-wrap items-center gap-3">
        <bdi dir="ltr" className="font-mono text-title font-semibold">
          {order.number}
        </bdi>
        <CopyButton text={order.number} iconOnly />
        <OrderStatus status={order.status} late={order.isLate} />
      </div>
      <MessageWarning order={order} />
      {permissions.admin && !canWrite && <Alert tone="info">{t("readOnly")}</Alert>}
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="grid min-w-0 gap-6">
          <OrderItems order={order} />
          <OrderHistory order={order} canWrite={canWrite} saved={saved} reload={reload} />
        </div>
        <div className="grid min-w-0 gap-6">
          <ContactCards
            order={order}
            correct={
              canWrite && order.canCorrectDelivery && !order.erasedAt
                ? () => dialog.show("delivery")
                : undefined
            }
          />
          <OrderTotals order={order} />
          <AdminNote
            key={order.version}
            order={order}
            canWrite={canWrite && !order.erasedAt}
            saved={saved}
            reload={reload}
          />
        </div>
      </div>
      {dialog.subject === "delivery" ? (
        <DeliveryDrawer
          key={dialog.visit}
          order={order}
          dialog={dialog}
          saved={saved}
          reload={reload}
        />
      ) : dialog.subject === "return" ? (
        <ReturnDialog
          key={dialog.visit}
          order={order}
          dialog={dialog}
          saved={saved}
          reload={reload}
        />
      ) : (
        dialog.subject && (
          <StatusDialog
            key={dialog.visit}
            order={order}
            status={dialog.subject}
            dialog={dialog}
            saved={saved}
            reload={reload}
          />
        )
      )}
    </>
  );
}

function OrderTotals({ order }: { order: Order }) {
  const t = useTranslations("dashboard.orders");
  return (
    <OrderSummary
      title={t("totals")}
      lines={useOrderAmounts(order)}
      totalLabel={t("amountToCollect")}
      total={order.amountToCollect}
    />
  );
}

function OrderItems({ order }: { order: Order }) {
  const t = useTranslations("dashboard.orders");
  const { lang, num, money } = useLocale();
  return (
    <Card title={t("items")}>
      <ul className="divide-y divide-line">
        {order.items.map((item) => {
          const color = lang === "ar" ? item.colorNameAr : item.colorNameEn;
          return (
            <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div className="flex min-w-0 items-center gap-3">
                {item.imageUrl && (
                  // eslint-disable-next-line @next/next/no-img-element -- the snapshot has an already-sized image
                  <img
                    src={item.imageUrl}
                    alt=""
                    width={56}
                    height={64}
                    className="h-16 w-14 flex-none rounded-sm object-cover"
                  />
                )}
                <div className="grid gap-1">
                  <bdi className="font-semibold">
                    {lang === "ar" ? item.productNameAr : item.productNameEn}
                  </bdi>
                  <span className="flex flex-wrap gap-x-2 text-caption text-ink-muted">
                    <bdi dir="ltr">{item.sku}</bdi>
                    {color && <bdi>{color}</bdi>}
                    {item.sizeCode && <bdi dir="ltr">{item.sizeCode}</bdi>}
                  </span>
                  <span className="text-body-sm">
                    <Price amount={item.unitPrice} size="sm" /> × {num(item.quantity)}
                  </span>
                </div>
              </div>
              <div className="grid justify-items-end gap-1">
                <Price amount={item.lineTotal} size="sm" />
                {item.discount > 0 && (
                  <span className="text-body-sm text-accent-text tabular-nums">
                    {t("lineDiscount", { amount: money(item.discount) })}
                  </span>
                )}
                {item.returnedAt && <Badge tone="danger">{t("returnedLine")}</Badge>}
              </div>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

function ContactCards({ order, correct }: { order: Order; correct?: () => void }) {
  const t = useTranslations("dashboard.orders");
  const { lang } = useLocale();
  const { customer, delivery } = order;
  return (
    <>
      <Card title={t("customer")}>
        {customer?.name ? (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <Link
              href={`/${lang}/customers/${customer.id}`}
              className="rounded-xs font-semibold wrap-anywhere text-ink-heading hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
            >
              <bdi>{customer.name}</bdi>
            </Link>
            {customer.isBlocked && <BlockedBadge />}
          </div>
        ) : (
          <p>{t("deletedCustomer")}</p>
        )}
        <Contact phone={customer?.phone} label={t("customerWhatsApp")} />
        {order.customerNote && (
          <p className="whitespace-pre-wrap">
            <bdi>{order.customerNote}</bdi>
          </p>
        )}
      </Card>
      {delivery && (
        <Card
          title={t("delivery")}
          action={
            correct && (
              <Button variant="outline" size="sm" onClick={correct}>
                {t("correctDelivery")}
              </Button>
            )
          }
        >
          {delivery.recipientName && <bdi>{delivery.recipientName}</bdi>}
          {delivery.hasOtherRecipient ? (
            <Contact phone={delivery.recipientPhone} label={t("recipientWhatsApp")} />
          ) : (
            delivery.recipientPhone && (
              <bdi dir="ltr" className="self-start">
                {delivery.recipientPhone}
              </bdi>
            )
          )}
          <OrderAddress delivery={delivery} />
          {delivery.extraPhone && (
            <p>
              {t("extraPhone")} <bdi dir="ltr">{delivery.extraPhone}</bdi>
            </p>
          )}
        </Card>
      )}
    </>
  );
}

function Contact({ phone, label }: { phone?: string | null; label: string }) {
  if (!phone) return null;
  return (
    <div className="flex flex-wrap items-center gap-x-3">
      <bdi dir="ltr">{phone}</bdi>
      <a
        className="text-accent-text underline underline-offset-4"
        href={whatsAppLink(phone)}
        target="_blank"
        rel="noopener noreferrer"
      >
        {label}
      </a>
    </div>
  );
}

function OrderHistory({ order, ...actions }: { order: Order; canWrite: boolean } & WriteResult) {
  const t = useTranslations("dashboard.orders");
  const { lang } = useLocale();
  return (
    <Card title={t("history")}>
      <ol className="divide-y divide-line">
        {order.history.map((entry) => {
          const message = messageFor(order, entry);
          return (
            <li key={entry.id} className="grid gap-1 py-3">
              <div className="flex flex-wrap justify-between gap-2">
                <span className="font-semibold">
                  {entry.kind === "StatusChanged"
                    ? t(`statuses.${entry.toStatus}`)
                    : t(`events.${entry.kind}`)}
                </span>
                <time dateTime={entry.createdAt} className="text-caption text-ink-muted">
                  {formatShortDate(entry.createdAt, lang)} {formatTime(entry.createdAt, lang)}
                </time>
              </div>
              {entry.adminName && (
                <bdi className="text-body-sm text-ink-muted">{entry.adminName}</bdi>
              )}
              {entry.changedFields?.length ? (
                <p className="text-body-sm text-ink-muted">
                  {entry.changedFields
                    .map((field) => {
                      const key = `changedFields.${field}` as Parameters<typeof t>[0];
                      return t.has(key) ? t(key) : field;
                    })
                    .join(t("addressSeparator"))}
                </p>
              ) : null}
              {entry.kind === "StatusChanged" &&
                entry.toStatus === "Cancelled" &&
                order.cancelReason && (
                  <p className="text-body-sm text-ink-muted">
                    {t("cancelReason")} {t(`reasons.${order.cancelReason}`)}
                  </p>
                )}
              {entry.note && (
                <p className="whitespace-pre-wrap">
                  <bdi>{entry.note}</bdi>
                </p>
              )}
              {message && <OrderMessage message={message} order={order} {...actions} />}
            </li>
          );
        })}
      </ol>
    </Card>
  );
}

function AdminNote({
  order,
  canWrite,
  saved,
  reload,
}: { order: Order; canWrite: boolean } & WriteResult) {
  const t = useTranslations("dashboard.orders");
  const [note, setNote] = useState(order.adminNote ?? "");
  const save = useApi().useMutation("put", "/api/v1/admin/orders/{id}/note");

  return (
    <Card title={t("adminNote")}>
      {canWrite ? (
        <form
          className="grid gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            if (save.isPending || staleOrder(save.error) || note.trim() === (order.adminNote ?? ""))
              return;
            save.mutate(
              {
                ...orderRequest(order.id),
                body: { note: note.trim() || null, version: order.version },
              },
              { onSuccess: saved },
            );
          }}
        >
          <TextArea
            label={t("note")}
            hint={t("notePrivate")}
            value={note}
            maxLength={1000}
            onChange={({ currentTarget: { value } }) => setNote(value)}
          />
          <WriteError error={save.error} reload={reload} />
          <Button
            type="submit"
            variant="outline"
            size="sm"
            className="justify-self-start"
            loading={save.isPending}
            disabled={staleOrder(save.error) || note.trim() === (order.adminNote ?? "")}
          >
            {t("saveNote")}
          </Button>
        </form>
      ) : (
        <p className="whitespace-pre-wrap">
          <bdi>{order.adminNote || t("noNote")}</bdi>
        </p>
      )}
    </Card>
  );
}
