import type { Locale } from "@dar-khadija/i18n";
import { Button, ProductImage, Rating } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import type { Order } from "@/lib/orders/useOrders";
import { storedImageOptions } from "../StoredImage";
import { AccountCard } from "./AccountCard";

/** What she kept of a delivered order: each product leads to the form on its page (013, FR-013). */
export function RateOrderCard({ locale, products }: { locale: Locale; products: Order["toRate"] }) {
  const t = useTranslations("storefront.account.orders.order.rate");

  return (
    <AccountCard title={t("title")}>
      <ul className="-my-4 divide-y divide-line">
        {products.map(({ productId, slug, name, imageUrl, rating }) => (
          <li key={productId} className="flex items-center gap-4 py-4">
            <ProductImage
              src={imageUrl ?? undefined}
              alt=""
              sizes="56px"
              iconSize={20}
              {...storedImageOptions}
              className="w-14 flex-none rounded-sm"
            />
            {/* On a phone the button stands under the name. */}
            <div className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-3">
              <div className="grid min-w-40 flex-1 justify-items-start gap-1">
                <h3 className="text-body font-medium wrap-anywhere text-ink">{name}</h3>
                {rating !== null && <Rating value={rating} locale={locale} />}
              </div>
              <Button
                variant="outline"
                href={`/${locale}/p/${slug}#rate`}
                prefetch={false}
                aria-label={t(rating === null ? "startNamed" : "editNamed", { name })}
              >
                {t(rating === null ? "start" : "edit")}
              </Button>
            </div>
          </li>
        ))}
      </ul>
    </AccountCard>
  );
}
