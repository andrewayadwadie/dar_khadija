"use client";

import Link from "next/link";
import { cx } from "../cx";
import { type Locale, useLocale } from "../locale/LocaleProvider";
import { useControlled } from "../use-controlled";
import { IconButton } from "./IconButton";
import { Price } from "./Price";
import { ProductImage, type ProductImageProps } from "./ProductImage";
import { QuantityStepper } from "./QuantityStepper";

export interface CartItemProps {
  name: string;
  /** Of one piece. The line shows it times the quantity; the server works out what is paid. */
  price: number;
  compareAt?: number;
  quantity?: number;
  onQuantity?: (quantity: number) => void;
  onRemove?: () => void;
  /** The product's page. */
  href?: string;
  image?: ProductImageProps["src"];
  blurDataURL?: string;
  unoptimized?: boolean;
  /** Such as the colour and size. */
  variant?: string;
  max?: number;
  /** What she should know about the line. Several are shown under each other. */
  note?: string | readonly string[];
  /** A change is on its way: it takes no presses meanwhile, but keeps the focus. */
  busy?: boolean;
  /** It cannot be bought any more, only removed. Say why in `note`. */
  unavailable?: boolean;
  /** A piece of an order: she sees how many, and changes nothing here. */
  readOnly?: boolean;
  currency?: string;
  locale?: Locale;
}

export function CartItem({
  name,
  price,
  compareAt,
  quantity,
  onQuantity,
  onRemove,
  href,
  image,
  blurDataURL,
  unoptimized,
  variant,
  max,
  note,
  busy = false,
  unavailable = false,
  readOnly = false,
  currency,
  locale,
}: CartItemProps) {
  const { t, num } = useLocale(locale);
  const [pieces, setPieces] = useControlled(quantity, 1, onQuantity);
  const notes = typeof note === "string" ? [note] : (note ?? []);
  const picture = (
    <ProductImage
      src={image}
      alt=""
      sizes="96px"
      iconSize={28}
      blurDataURL={blurDataURL}
      unoptimized={unoptimized}
      className="rounded-sm"
      // Only the picture fades: faded words would be too hard to read.
      imageClassName={cx("transition-opacity duration-fast", (busy || unavailable) && "opacity-50")}
    />
  );

  return (
    <div aria-busy={busy} className="flex gap-4 border-b border-line py-4">
      <div className="w-24 flex-none self-start">
        {href ? (
          <Link href={href} prefetch={false} tabIndex={-1} aria-hidden="true">
            {picture}
          </Link>
        ) : (
          picture
        )}
      </div>
      <div className="grid min-w-0 flex-1 content-between gap-3">
        <div className="flex justify-between gap-2">
          <div className="min-w-0">
            <h3 className="text-body font-medium wrap-anywhere">
              {href ? (
                <Link href={href} prefetch={false} className="hover:text-accent-text">
                  {name}
                </Link>
              ) : (
                name
              )}
            </h3>
            {variant && <p className="mt-0.5 text-body-sm text-ink-muted">{variant}</p>}
          </div>
          {!readOnly && (
            <IconButton
              icon="trash"
              size="sm"
              label={`${t("remove")} ${name}`}
              onClick={() => !busy && onRemove?.()}
              className="-mt-1.5 text-ink-muted!"
            />
          )}
        </div>
        {!unavailable && (
          <div className="flex flex-wrap items-center justify-between gap-3">
            {readOnly ? (
              <p className="text-body-sm text-ink-muted">
                {t("quantity")}: {num(pieces)}
              </p>
            ) : (
              <QuantityStepper
                size="sm"
                value={pieces}
                onChange={(next) => !busy && setPieces(next)}
                max={max}
                label={`${t("quantity")}: ${name}`}
                locale={locale}
              />
            )}
            <Price
              amount={price * pieces}
              compareAt={compareAt && compareAt * pieces}
              currency={currency}
              locale={locale}
              showDiscount={false}
            />
          </div>
        )}
        {notes.length > 0 && (
          <div className="grid gap-1 text-body-sm text-warning">
            {notes.map((text) => (
              <p key={text}>{text}</p>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
