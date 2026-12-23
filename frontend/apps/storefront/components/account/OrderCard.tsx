import { formatDate, formatNumber, type Locale } from "@dar-khadija/i18n";
import { ProductImage, Skeleton, useLocale } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import Link from "next/link";
import type { OrderCardData } from "@/lib/orders/useOrders";
import { storedImageOptions } from "../StoredImage";
import { OrderStatusBadge } from "./OrderStatusBadge";

/** With more pieces, the last place says how many more there are. */
const PLACES = 4;

const card = "grid gap-4 rounded-lg bg-surface-raised p-5 shadow-sm md:p-6";

/** One order in the list of hers. The whole card leads to its page. */
export function OrderCard({ order, locale }: { order: OrderCardData; locale: Locale }) {
  const t = useTranslations("storefront.account.orders");
  const { money } = useLocale(locale);
  const { orderNumber, images, itemsCount } = order;
  const shown = images.length > PLACES ? images.slice(0, PLACES - 1) : images;

  return (
    <li
      className={`relative ${card} transition-shadow duration-fast has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-focus motion-safe:hover:shadow-md`}
    >
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="grid gap-1">
          <h2 className="text-title-lg text-ink-heading">
            <Link
              href={`/${locale}/account/orders/${orderNumber}`}
              prefetch={false}
              className="outline-none after:absolute after:inset-0"
            >
              {t("order.title")}{" "}
              <bdi dir="ltr" className="whitespace-nowrap">
                {orderNumber}
              </bdi>
            </Link>
          </h2>
          <p className="text-body-sm text-ink-muted">
            {t("placed", { date: formatDate(order.placedAt, locale) })}
          </p>
        </div>
        <OrderStatusBadge status={order.status} />
      </div>
      <div className="flex items-end justify-between gap-4">
        <div className="flex min-h-15 gap-1.5">
          {shown.map((url, index) => (
            <ProductImage
              key={index}
              src={url}
              alt=""
              sizes="44px"
              {...storedImageOptions}
              className="w-11 rounded-sm"
            />
          ))}
          {images.length > shown.length && (
            <span className="grid w-11 place-items-center rounded-sm bg-surface-sunken text-body-sm font-semibold text-ink">
              +{formatNumber(images.length - shown.length, locale)}
            </span>
          )}
        </div>
        <div className="grid justify-items-end gap-0.5 whitespace-nowrap">
          <p className="text-body-sm text-ink-muted">
            {t("pieces", { count: itemsCount, shown: formatNumber(itemsCount, locale) })}
          </p>
          <p className="font-semibold text-ink tabular-nums">{money(order.total)}</p>
        </div>
      </div>
    </li>
  );
}

/** As high as a card, so nothing moves when the orders arrive. */
export function OrderCardPlaceholder() {
  return (
    <div aria-hidden className={card}>
      <div className="flex justify-between gap-4">
        <Skeleton className="h-13 w-1/2" />
        <Skeleton className="h-6 w-24" />
      </div>
      <Skeleton className="h-15" />
    </div>
  );
}
