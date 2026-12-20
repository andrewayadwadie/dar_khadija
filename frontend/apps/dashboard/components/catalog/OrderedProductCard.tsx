"use client";

import type { components } from "@dar-khadija/api-client";
import { Badge, Icon, Price } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { useProductName } from "@/app/[locale]/(admin)/catalog/products/products";

export type OrderedProduct = components["schemas"]["OrderedProduct"];

/** What a card of the arrange and best-seller screens shows: cover, name, price, and whether shoppers see it. */
export function OrderedProductCard({
  product,
  detail,
}: {
  product: OrderedProduct;
  /** A line under the name, such as the product's category. */
  detail?: ReactNode;
}) {
  const t = useTranslations("dashboard.catalog.products");
  const nameOf = useProductName();
  const { cover } = product;

  return (
    <div className="grid gap-2">
      <div
        className="grid aspect-square place-items-center overflow-hidden rounded-sm bg-surface-sunken"
        style={
          cover ? { backgroundImage: `url(${cover.lqip})`, backgroundSize: "cover" } : undefined
        }
      >
        {cover ? (
          // eslint-disable-next-line @next/next/no-img-element -- the API already made the sizes
          <img
            src={cover.url}
            srcSet={cover.widths
              .map((width) => `${cover.url.replace(/-\d+\.webp$/, `-${width}.webp`)} ${width}w`)
              .join(", ")}
            sizes="(min-width: 1024px) 20vw, (min-width: 640px) 30vw, 45vw"
            alt=""
            width={cover.width}
            height={cover.height}
            loading="lazy"
            className="size-full object-cover"
          />
        ) : (
          <Icon name="hanger" size={28} className="text-ink-muted" />
        )}
      </div>
      <div className="grid gap-1">
        <span className="line-clamp-2 text-label text-ink-heading">{nameOf(product)}</span>
        {detail && <span className="truncate text-body-sm text-ink-muted">{detail}</span>}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Price amount={product.price} size="sm" showDiscount={false} />
          {product.status !== "Active" && (
            <Badge tone={product.status === "Draft" ? "neutral" : "warning"}>
              {t(`statuses.${product.status}`)}
            </Badge>
          )}
        </div>
      </div>
    </div>
  );
}
