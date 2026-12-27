"use client";

import { useApi } from "@dar-khadija/api-client";
import { Button, Price, Rating, Skeleton, useLocale } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import Link from "next/link";
import type { ReactNode } from "react";
import { Card } from "@/components/Card";
import { LoadError } from "@/components/PageGuard";
import { useSettled } from "@/lib/use-settled";
import { useWhen } from "@/lib/use-when";
import { filtersPath as ordersPath } from "../orders/filters";
import { useReviewNames } from "../reviews/reviews";

/** Colleagues work on the same lists: she sees what is left whenever she comes back. */
const fresh = { staleTime: 0 };

const LATE = 3;
const REVIEWS = 2;
const MESSAGES = 2;

const linkClasses =
  "rounded-xs font-semibold text-ink-heading hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus";

// None of these bodies and filters holds a name or a phone, so they may be the key of a query.
const useLateOrders = () =>
  useApi().useQuery(
    "post",
    "/api/v1/admin/orders/search",
    { body: { late: true, page: 1, pageSize: LATE } },
    fresh,
  );

/** What waits for someone, whatever the period: late orders, comments to read and new messages. */
export function Attention() {
  const t = useTranslations("dashboard.overview");
  const orders = useLateOrders();
  // Only the answer says whether the late orders have a card, which moves the others.
  const isSettled = useSettled(orders);

  return (
    <section aria-labelledby="attention" className="grid grid-cols-1 gap-3">
      <h2 id="attention" className="font-display text-heading-3 text-ink-heading">
        {t("attention")}
      </h2>
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
        {isSettled ? (
          <>
            <LateOrdersCard orders={orders} className="lg:col-span-2" />
            <WaitingReviews />
            <NewMessages />
          </>
        ) : (
          <Skeleton className="h-60 rounded-lg! lg:col-span-2" />
        )}
      </div>
    </section>
  );
}

/** The late orders alone, for order staff. */
export function LateOrders() {
  const orders = useLateOrders();
  return useSettled(orders) && <LateOrdersCard orders={orders} />;
}

/** Orders nobody confirmed in a day. Without any there is nothing to say. */
function LateOrdersCard({
  orders,
  className,
}: {
  orders: ReturnType<typeof useLateOrders>;
  className?: string;
}) {
  const t = useTranslations("dashboard");
  const { lang } = useLocale();
  const when = useWhen();
  if (orders.data?.total === 0) return null;

  return (
    <Waiting
      className={className}
      list={orders}
      title={(n) => t("overview.late", { n })}
      lead={t("overview.lateLead")}
      link={{
        href: ordersPath(`/${lang}/orders`, { late: true, page: 1 }),
        label: t("overview.allLate"),
      }}
      rowKey={({ id }) => id}
      row={({ id, number, customerName, recipientName, placedAt, total }) => (
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <div className="grid gap-0.5">
            <Link href={`/${lang}/orders/${id}`} className={`justify-self-start ${linkClasses}`}>
              <bdi dir="ltr">{number}</bdi>
            </Link>
            <span className="text-body-sm text-ink-muted">
              <bdi>{customerName ?? recipientName ?? t("orders.deletedCustomer")}</bdi>
              {" · "}
              <time dateTime={placedAt}>{when(placedAt)}</time>
            </span>
          </div>
          <Price amount={total} size="sm" className="whitespace-nowrap" />
        </div>
      )}
    />
  );
}

function WaitingReviews() {
  const t = useTranslations("dashboard");
  const { lang } = useLocale();
  const when = useWhen();
  const { name, productName } = useReviewNames();
  const reviews = useApi().useQuery(
    "get",
    "/api/v1/admin/reviews",
    { params: { query: { status: "Pending", withComment: true, page: 1, pageSize: REVIEWS } } },
    fresh,
  );

  return (
    <Waiting
      list={reviews}
      title={(n) => t("overview.reviews", { n })}
      empty={t("reviews.emptyPending")}
      link={{ href: `/${lang}/reviews`, label: t("overview.reviewThem") }}
      rowKey={({ id }) => id}
      row={(review) => (
        <div className="grid gap-1">
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
            <span className="font-semibold text-ink-heading">{productName(review.product)}</span>
            <Rating value={review.rating} />
          </div>
          <p dir="auto" className="line-clamp-2 text-body-sm wrap-anywhere">
            {review.comment}
          </p>
          <p className="text-body-sm text-ink-muted">
            <bdi>{name(review)}</bdi>
            {" · "}
            <time dateTime={review.sentAt}>{when(review.sentAt)}</time>
          </p>
        </div>
      )}
    />
  );
}

function NewMessages() {
  const t = useTranslations("dashboard");
  const { lang } = useLocale();
  const when = useWhen();
  const messages = useApi().useQuery(
    "post",
    "/api/v1/admin/messages/search",
    { body: { status: "New", page: 1, pageSize: MESSAGES } },
    fresh,
  );

  return (
    <Waiting
      list={messages}
      title={(n) => t("overview.messages", { n })}
      empty={t("messages.emptyNew")}
      link={{ href: `/${lang}/messages`, label: t("overview.allMessages") }}
      rowKey={({ id }) => id}
      row={({ id, name, type, excerpt, sentAt }) => (
        <div className="grid gap-1">
          <Link
            href={`/${lang}/messages/${id}`}
            aria-label={t("messages.rowName", { name, topic: t(`messages.topics.${type}`) })}
            className={`justify-self-start wrap-anywhere ${linkClasses}`}
          >
            <bdi>{name}</bdi>
          </Link>
          <p dir="auto" className="line-clamp-2 text-body-sm wrap-anywhere">
            {excerpt}
          </p>
          <p className="text-body-sm text-ink-muted">
            {t(`messages.topics.${type}`)}
            {" · "}
            <time dateTime={sentAt}>{when(sentAt)}</time>
          </p>
        </div>
      )}
    />
  );
}

interface WaitingProps<Row> {
  list: {
    data?: { items: Row[]; total: number };
    isLoadingError: boolean;
    refetch: () => unknown;
  };
  /** With how many wait in all, of which the card shows the first. */
  title: (n: string) => string;
  lead?: string;
  empty?: string;
  link: { href: string; label: string };
  rowKey: (row: Row) => number;
  row: (row: Row) => ReactNode;
  className?: string;
}

/** The first few of a list, how many there are in all, and the way to the rest. */
function Waiting<Row>({
  list: { data, isLoadingError, refetch },
  title,
  lead,
  empty,
  link,
  rowKey,
  row,
  className,
}: WaitingProps<Row>) {
  const t = useTranslations("dashboard.common");
  const { num } = useLocale();

  return (
    <Card
      title={title(data ? num(data.total) : isLoadingError ? t("none") : "…")}
      lead={lead}
      className={className}
      action={
        <Button href={link.href} variant="link">
          {link.label}
        </Button>
      }
    >
      {isLoadingError ? (
        <LoadError onRetry={() => void refetch()} />
      ) : !data ? (
        <Skeleton className="h-40 rounded-md!" />
      ) : data.items.length === 0 ? (
        <p className="text-body text-ink-muted">{empty}</p>
      ) : (
        <ul className="divide-y divide-line">
          {data.items.map((item) => (
            <li key={rowKey(item)} className="py-3 first:pt-0 last:pb-0">
              {row(item)}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
