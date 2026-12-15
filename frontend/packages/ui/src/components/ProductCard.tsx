"use client";

import Link from "next/link";
import { useState } from "react";
import { cx } from "../cx";
import { type Locale, useLocale } from "../locale/LocaleProvider";
import { Badge, type BadgeProps } from "./Badge";
import { Button } from "./Button";
import type { ColorOption } from "./ColorSwatches";
import { IconButton } from "./IconButton";
import { Price } from "./Price";
import { ProductImage, type ProductImageProps } from "./ProductImage";
import { Rating } from "./Rating";

export interface ProductCardProps {
  name: string;
  price: number;
  image?: ProductImageProps["src"];
  href?: string;
  category?: string;
  compareAt?: number;
  badge?: { tone: BadgeProps["tone"]; label: string };
  rating?: { value: number; count?: number };
  colors?: ColorOption[];
  wished?: boolean;
  /** With it the owner keeps the favourite; without it the card does. */
  onWish?: (wished: boolean) => void;
  onAdd?: () => void;
  addLabel?: string;
  soldOut?: boolean;
  currency?: string;
  locale?: Locale;
}

const MAX_COLORS = 4;

export function ProductCard({
  name,
  price,
  image,
  href = "#",
  category,
  compareAt,
  badge,
  rating,
  colors = [],
  wished = false,
  onWish,
  onAdd,
  addLabel,
  soldOut,
  currency,
  locale,
}: ProductCardProps) {
  const { t } = useLocale(locale);
  const [ownWish, setOwnWish] = useState(wished);
  const active = onWish ? wished : ownWish;

  return (
    <article className="group/card grid content-start gap-3">
      <ProductImage
        src={image}
        alt={name}
        sizes="(min-width: 1024px) 25vw, (min-width: 768px) 33vw, 50vw"
        className="rounded-md"
        imageClassName={cx(
          "transition-[scale] duration-base motion-safe:group-hover/card:scale-103",
          soldOut && "opacity-55",
        )}
      >
        {badge && (
          <div className="absolute start-3 top-3">
            <Badge tone={badge.tone}>{badge.label}</Badge>
          </div>
        )}
        <IconButton
          icon="heart"
          variant="soft"
          size="sm"
          active={active}
          label={t(active ? "wishRemove" : "wishAdd")}
          onClick={() => (onWish ?? setOwnWish)(!active)}
          className="absolute! end-2 top-2"
        />
        {!soldOut && (
          // Touch screens have no hover: there she adds it on the product page.
          <div className="absolute inset-x-3 bottom-3 opacity-0 transition duration-base group-focus-within/card:opacity-100 group-hover/card:opacity-100 motion-safe:translate-y-2 motion-safe:group-focus-within/card:translate-y-0 motion-safe:group-hover/card:translate-y-0 [@media(hover:none)]:hidden">
            <Button size="sm" block iconStart="bag" onClick={onAdd}>
              {addLabel ?? t("addToBag")}
            </Button>
          </div>
        )}
      </ProductImage>
      <div className="grid justify-items-start gap-1.5">
        {category && <p className="text-caption font-normal text-ink-muted">{category}</p>}
        <h3 className="line-clamp-2 text-title">
          <Link href={href} className="text-ink hover:text-accent-text">
            {name}
          </Link>
        </h3>
        {rating && <Rating {...rating} size={14} locale={locale} />}
        {soldOut ? (
          <Badge tone="danger">{t("soldOut")}</Badge>
        ) : (
          <Price
            amount={price}
            compareAt={compareAt}
            currency={currency}
            locale={locale}
            showDiscount={false}
          />
        )}
        {colors.length > 0 && <ColorDots colors={colors} locale={locale} />}
      </div>
    </article>
  );
}

function ColorDots({ colors, locale }: { colors: ColorOption[]; locale?: Locale }) {
  const { lang, t, num } = useLocale(locale);
  const names = colors.map(({ name }) => name).join(lang === "ar" ? "، " : ", ");
  const more = colors.length - MAX_COLORS;

  return (
    <div role="img" aria-label={`${t("colours")}: ${names}`} className="flex items-center gap-1.5">
      {colors.slice(0, MAX_COLORS).map(({ name, hex }) => (
        <span
          key={name}
          style={{ background: hex }}
          className="size-3.5 rounded-pill inset-ring inset-ring-line-strong"
        />
      ))}
      {more > 0 && <span className="text-caption font-normal text-ink-muted">+{num(more)}</span>}
    </div>
  );
}
