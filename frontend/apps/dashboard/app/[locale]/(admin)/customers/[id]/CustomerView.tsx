"use client";

import { useApi } from "@dar-khadija/api-client";
import { formatDate, formatShortDate, formatTime, Phone } from "@dar-khadija/i18n";
import { Alert, Badge, Button, Rating, Skeleton, useLocale, whatsAppLink } from "@dar-khadija/ui";
import { Phone as PhoneIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { Fragment, type ReactNode } from "react";
import { Card } from "@/components/Card";
import { CopyButton } from "@/components/CopyButton";
import { type Column, DataTable } from "@/components/DataTable";
import { OrderAddress } from "@/components/OrderAddress";
import { LoadError } from "@/components/PageGuard";
import { PageHeader } from "@/components/PageHeader";
import { usePermissions } from "@/lib/auth/use-permissions";
import { useDialogState } from "@/lib/use-dialog-state";
import { errorCode, useErrorText } from "@/lib/use-error-text";
import { useSettled } from "@/lib/use-settled";
import { useWhen } from "@/lib/use-when";
import { OrderLink } from "../../coupons/[id]/report/UsesTable";
import { MessageBadges } from "../../messages/columns";
import { OrderStatus, useColumns as useOrderColumns } from "../../orders/columns";
import { ReviewBadges } from "../../reviews/columns";
import { useReviewNames } from "../../reviews/reviews";
import { type Customer, CUSTOMER, type CustomerDetails, DETAILS, NOT_FOUND } from "../customers";
import { BlockDialog, dangerButton, UnblockDialog } from "./BlockDialog";
import { MoreCard, PAGE_SIZE, usePages } from "./MoreCard";

/** "٢٦ ديسمبر ١٠:٠١ ص" */
function useMoment() {
  const { lang } = useLocale();
  return (at: string) => `${formatShortDate(at, lang)} ${formatTime(at, lang)}`;
}

/** One customer. What the role may not read is not asked for. */
export function CustomerView({ id }: { id: number }) {
  const t = useTranslations("dashboard");
  const { lang } = useLocale();
  const { can } = usePermissions();
  const errorText = useErrorText();
  const view = useApi().useQuery(
    "get",
    CUSTOMER,
    { params: { path: { id } } },
    // She may have ordered or been blocked since.
    { staleTime: 0 },
  );
  const isFull = can("customers.full");
  // Why she is blocked stands above everything else, so the page opens with it.
  const isSettled = useSettled(view, useDetails(id, isFull));
  const dialog = useDialogState<"block" | "unblock">();
  const customer = view.data;
  const breadcrumbs = [
    { label: t("customers.title"), href: `/${lang}/customers` },
    { label: t("orders.customer") },
  ];
  const isGone = errorCode(view.error) === NOT_FOUND;

  if (!customer || isGone || !isSettled)
    return (
      <>
        <PageHeader title={t("orders.customer")} breadcrumbs={breadcrumbs} />
        {isGone ? (
          <Alert tone="warning">{errorText(view.error)}</Alert>
        ) : view.isError ? (
          <LoadError onRetry={() => void view.refetch()} />
        ) : (
          <Skeleton className="h-72 rounded-lg!" />
        )}
      </>
    );

  const { isBlocked, phone } = customer;
  return (
    <>
      <PageHeader
        title={customer.name}
        breadcrumbs={breadcrumbs}
        action={
          <div className="flex flex-wrap gap-2">
            <Button href={whatsAppLink(phone)} newTab variant="outline" iconStart="whatsapp">
              {t("orders.customerWhatsApp")}
            </Button>
            <Button href={`tel:${phone}`} variant="outline" iconStart={PhoneIcon}>
              {t("messages.message.call")}
            </Button>
            {/* One button for both, so that the focus is still there when a dialog closes. */}
            {can("customers.write") && (
              <Button
                variant="outline"
                className={isBlocked ? undefined : dangerButton}
                onClick={() => dialog.show(isBlocked ? "unblock" : "block")}
              >
                {t(isBlocked ? "customers.unblock.button" : "customers.block.button")}
              </Button>
            )}
          </div>
        }
      />
      <div className="flex flex-wrap items-center gap-3 text-title font-semibold text-ink-heading">
        <Phone>{phone}</Phone>
        <CopyButton text={phone} iconOnly />
      </div>
      {isBlocked &&
        (isFull ? <WhyBlocked id={id} /> : <Blocked>{t("customers.block.staff")}</Blocked>)}
      {isFull && <Figures id={id} />}
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Lists id={id} />
        <div className="grid min-w-0 gap-6">
          {isFull && <Details id={id} phone={phone} />}
          <Addresses addresses={customer.addresses} />
        </div>
      </div>
      {dialog.subject === "block" && (
        <BlockDialog key={dialog.visit} customer={customer} dialog={dialog} />
      )}
      {dialog.subject === "unblock" && (
        <UnblockDialog key={dialog.visit} customer={customer} dialog={dialog} />
      )}
    </>
  );
}

/** The figures, the profile and the block come in one answer. */
const useDetails = (id: number, enabled = true) =>
  useApi().useQuery("get", DETAILS, { params: { path: { id } } }, { staleTime: 0, enabled });

function Blocked({ children }: { children?: ReactNode }) {
  const t = useTranslations("dashboard.customers.block");
  return (
    <Alert tone="danger" title={t("isBlocked")}>
      {children}
    </Alert>
  );
}

function WhyBlocked({ id }: { id: number }) {
  const t = useTranslations("dashboard.customers.block");
  const moment = useMoment();
  const block = useDetails(id).data?.block;

  return (
    <Blocked>
      {block && (
        <>
          <p className="wrap-anywhere whitespace-pre-line">
            {t.rich("why", { reason: () => <bdi>{block.reason}</bdi> })}
          </p>
          <p>{t.rich("who", { admin: () => <bdi>{block.by}</bdi>, date: moment(block.at) })}</p>
        </>
      )}
    </Blocked>
  );
}

function Figures({ id }: { id: number }) {
  const t = useTranslations("dashboard.customers.customer");
  const { num, money } = useLocale();
  const { data, isLoadingError, refetch } = useDetails(id);
  const figures: [string, (details: CustomerDetails) => string][] = [
    [t("allOrders"), ({ orders }) => num(orders)],
    [t("delivered"), ({ delivered }) => num(delivered)],
    [t("cancelled"), ({ cancelled }) => num(cancelled)],
    [t("returned"), ({ returned }) => num(returned)],
    [t("totalSpent"), ({ totalSpent }) => money(totalSpent)],
  ];

  return (
    <Card title={t("figures")}>
      {isLoadingError ? (
        <LoadError onRetry={() => void refetch()} />
      ) : (
        <dl className="grid grid-cols-2 gap-4 sm:grid-cols-5">
          {figures.map(([name, of]) => (
            <div key={name} className="grid content-start gap-1 max-sm:last:col-span-2">
              <dt className="text-label text-ink-muted">{name}</dt>
              <dd className="font-display text-heading-3 text-ink-heading tabular-nums">
                {data ? of(data) : <Skeleton className="h-[1lh] w-16" />}
              </dd>
            </div>
          ))}
        </dl>
      )}
    </Card>
  );
}

function Details({ id, phone }: { id: number; phone: string }) {
  const t = useTranslations("dashboard");
  const { lang } = useLocale();
  const moment = useMoment();
  const { data, isLoadingError, refetch } = useDetails(id);
  const day = (date: string) => <time dateTime={date}>{formatDate(date, lang)}</time>;
  const rows: [string, ReactNode][] = data
    ? [
        [t("customers.customer.phone"), <Phone key="phone">{phone}</Phone>],
        [
          t("customers.customer.email"),
          data.email === null ? (
            <span className="text-ink-muted">{t("customers.customer.noEmail")}</span>
          ) : (
            <bdi dir="ltr">{data.email}</bdi>
          ),
        ],
        [t("customers.customer.gender"), t(`customers.genders.${data.gender}`)],
        [t("customers.customer.dateOfBirth"), day(data.dateOfBirth)],
        [t("customers.customer.language"), t(`messages.message.languages.${data.locale}`)],
        [t("customers.customer.registered"), day(data.registeredAt)],
        [
          t("customers.customer.lastSignIn"),
          <time key="signIn" dateTime={data.lastSignInAt}>
            {moment(data.lastSignInAt)}
          </time>,
        ],
      ]
    : [];

  return (
    <Card title={t("customers.customer.details")}>
      {isLoadingError ? (
        <LoadError onRetry={() => void refetch()} />
      ) : !data ? (
        <Skeleton className="h-56 rounded-md!" />
      ) : (
        <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-6 gap-y-2 text-body">
          {rows.map(([name, value]) => (
            <Fragment key={name}>
              <dt className="text-ink-muted">{name}</dt>
              <dd className="wrap-anywhere text-ink">{value}</dd>
            </Fragment>
          ))}
        </dl>
      )}
    </Card>
  );
}

function Addresses({ addresses }: Pick<Customer, "addresses">) {
  const t = useTranslations("dashboard");
  return (
    <Card title={t("customers.customer.addresses")}>
      {addresses.length === 0 ? (
        <p className="text-body text-ink-muted">{t("customers.customer.noAddresses")}</p>
      ) : (
        <ul className="divide-y divide-line">
          {addresses.map((address) => (
            <li key={address.id} className="grid gap-1 py-3 first:pt-0 last:pb-0">
              {(address.label || address.isDefault) && (
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  {address.label && (
                    <bdi className="font-semibold wrap-anywhere text-ink-heading">
                      {address.label}
                    </bdi>
                  )}
                  {address.isDefault && <Badge>{t("customers.customer.defaultAddress")}</Badge>}
                </div>
              )}
              <OrderAddress delivery={address} />
              {address.extraPhone && (
                <p className="text-body-sm text-ink-muted">
                  {t("orders.extraPhone")} <Phone>{address.extraPhone}</Phone>
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

/** Her lists stand one below the other. They come together, or every answer would move the next ones. */
function Lists({ id }: { id: number }) {
  const { can } = usePermissions();
  const isFull = can("customers.full");
  const orders = useOrders(id, can("orders.read"));
  const messages = useMessages(id, can("messages.read"));
  const reviews = useReviews(id, isFull && can("reviews.read"));
  const coupons = useCoupons(id, isFull);

  if (!useSettled(orders, messages, reviews, coupons))
    return <Skeleton className="h-96 rounded-lg!" />;
  return (
    <div className="grid min-w-0 gap-6">
      {can("orders.read") && <Orders list={orders} />}
      {can("messages.read") && <Messages list={messages} />}
      {isFull && can("reviews.read") && <Reviews list={reviews} />}
      {isFull && <Coupons list={coupons} />}
    </div>
  );
}

function useOrders(id: number, enabled: boolean) {
  const api = useApi();
  return usePages(
    ["dashboard-orders", "customer", id],
    (page) =>
      api.queryOptions("post", "/api/v1/admin/orders/search", {
        body: { customerId: id, page, pageSize: PAGE_SIZE },
      }),
    enabled,
  );
}

const orderColumns = new Set(["number", "status", "placed", "total"]);

function Orders({ list }: { list: ReturnType<typeof useOrders> }) {
  const t = useTranslations("dashboard.customers.customer");
  const columns = useOrderColumns().filter((column) => orderColumns.has(column.id));

  return (
    <MoreCard title={t("orders")} list={list} rowKey={(order) => order.id} empty={t("noOrders")}>
      {(rows) => (
        <DataTable
          caption={t("orders")}
          cards
          columns={columns}
          rows={rows}
          rowKey={(order) => order.id}
          empty={null}
        />
      )}
    </MoreCard>
  );
}

function useMessages(id: number, enabled: boolean) {
  const api = useApi();
  return usePages(
    ["dashboard-messages", "customer", id],
    (page) =>
      api.queryOptions("post", "/api/v1/admin/messages/search", {
        body: { customerId: id, page, pageSize: PAGE_SIZE },
      }),
    enabled,
  );
}

function Messages({ list }: { list: ReturnType<typeof useMessages> }) {
  const t = useTranslations("dashboard");
  const { lang } = useLocale();
  const when = useWhen();

  return (
    <MoreCard
      title={t("customers.customer.messages")}
      lead={t("customers.customer.messagesLead")}
      list={list}
      rowKey={(message) => message.id}
      empty={t("customers.customer.noMessages")}
    >
      {(rows) => (
        <Rows>
          {rows.map((message) => {
            const topic = t(`messages.topics.${message.type}`);
            return (
              <Row key={message.id}>
                <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
                  <Link
                    href={`/${lang}/messages/${message.id}`}
                    aria-label={t("messages.rowName", { name: message.name, topic })}
                    className="rounded-xs font-semibold text-ink-heading hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                  >
                    {topic}
                  </Link>
                  <MessageBadges {...message} />
                </div>
                <p dir="auto" className="line-clamp-2 text-body-sm wrap-anywhere">
                  {message.excerpt}
                </p>
                <time dateTime={message.sentAt} className="text-body-sm text-ink-muted">
                  {when(message.sentAt)}
                </time>
              </Row>
            );
          })}
        </Rows>
      )}
    </MoreCard>
  );
}

function useReviews(id: number, enabled: boolean) {
  const api = useApi();
  return usePages(
    ["dashboard-reviews", "customer", id],
    (page) =>
      api.queryOptions("get", "/api/v1/admin/reviews", {
        params: { query: { customerId: id, page, pageSize: PAGE_SIZE } },
      }),
    enabled,
  );
}

function Reviews({ list }: { list: ReturnType<typeof useReviews> }) {
  const t = useTranslations("dashboard");
  const when = useWhen();
  const { productName } = useReviewNames();

  return (
    <MoreCard
      title={t("customers.customer.reviews")}
      list={list}
      rowKey={(review) => review.id}
      empty={t("customers.customer.noReviews")}
    >
      {(rows) => (
        <Rows>
          {rows.map((review) => (
            <Row key={review.id}>
              <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
                <span className="font-semibold text-ink-heading">
                  {productName(review.product)}
                </span>
                <ReviewBadges review={review} />
              </div>
              <Rating value={review.rating} />
              {review.comment !== null && (
                <p dir="auto" className="text-body-sm wrap-anywhere">
                  {review.comment}
                </p>
              )}
              <time dateTime={review.sentAt} className="text-body-sm text-ink-muted">
                {when(review.sentAt)}
              </time>
            </Row>
          ))}
        </Rows>
      )}
    </MoreCard>
  );
}

function useCoupons(id: number, enabled: boolean) {
  const api = useApi();
  return usePages(
    ["dashboard-coupons", "customer", id],
    (page) =>
      api.queryOptions("get", "/api/v1/admin/customers/{id}/coupons", {
        params: { path: { id }, query: { page, pageSize: PAGE_SIZE } },
      }),
    enabled,
  );
}

function Coupons({ list }: { list: ReturnType<typeof useCoupons> }) {
  const t = useTranslations("dashboard.customers.customer");
  const { lang, money } = useLocale();
  type Use = NonNullable<typeof list.data>["pages"][number]["items"][number];
  const columns: Column<Use>[] = [
    {
      id: "code",
      header: t("columns.code"),
      cell: ({ code }) => (
        <bdi dir="ltr" className="whitespace-nowrap">
          {code}
        </bdi>
      ),
    },
    {
      id: "order",
      header: t("columns.order"),
      cell: ({ orderId, orderNumber }) => <OrderLink id={orderId} number={orderNumber} />,
    },
    {
      id: "date",
      header: t("columns.date"),
      cell: ({ placedAt }) => (
        <time dateTime={placedAt} className="whitespace-nowrap">
          {formatShortDate(placedAt, lang)}
        </time>
      ),
    },
    {
      id: "status",
      header: t("columns.status"),
      cell: ({ status }) => <OrderStatus status={status} />,
    },
    {
      id: "discount",
      header: t("columns.discount"),
      cell: ({ discount }) => <span className="whitespace-nowrap">{money(discount)}</span>,
      className: "tabular-nums",
    },
  ];

  return (
    <MoreCard title={t("coupons")} list={list} rowKey={(use) => use.orderId} empty={t("noCoupons")}>
      {(rows) => (
        <DataTable
          caption={t("coupons")}
          cards
          columns={columns}
          rows={rows}
          rowKey={(use) => use.orderId}
          empty={null}
        />
      )}
    </MoreCard>
  );
}

const Rows = ({ children }: { children: ReactNode }) => (
  <ul className="divide-y divide-line">{children}</ul>
);

const Row = ({ children }: { children: ReactNode }) => (
  <li className="grid gap-1 rounded-xs py-3 outline-none first:pt-0 last:pb-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus">
    {children}
  </li>
);
