"use client";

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
  image?: ProductImageProps["src"];
  /** Such as the colour and size. */
  variant?: string;
  max?: number;
  note?: string;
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
  image,
  variant,
  max,
  note,
  currency,
  locale,
}: CartItemProps) {
  const { t } = useLocale(locale);
  const [pieces, setPieces] = useControlled(quantity, 1, onQuantity);

  return (
    <div className="flex gap-4 border-b border-line py-4">
      <ProductImage
        src={image}
        alt=""
        sizes="96px"
        iconSize={28}
        className="w-24 flex-none self-start rounded-sm"
      />
      <div className="grid min-w-0 flex-1 content-between gap-3">
        <div className="flex justify-between gap-2">
          <div>
            <h3 className="text-body font-medium">{name}</h3>
            {variant && <p className="mt-0.5 text-body-sm text-ink-muted">{variant}</p>}
          </div>
          <IconButton
            icon="trash"
            size="sm"
            label={`${t("remove")} ${name}`}
            onClick={onRemove}
            className="-mt-1.5 text-ink-muted!"
          />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <QuantityStepper
            size="sm"
            value={pieces}
            onChange={setPieces}
            max={max}
            label={`${t("quantity")}: ${name}`}
            locale={locale}
          />
          <Price
            amount={price * pieces}
            compareAt={compareAt && compareAt * pieces}
            currency={currency}
            locale={locale}
            showDiscount={false}
          />
        </div>
        {note && <p className="text-body-sm text-warning">{note}</p>}
      </div>
    </div>
  );
}
