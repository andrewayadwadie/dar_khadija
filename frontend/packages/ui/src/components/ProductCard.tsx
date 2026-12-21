"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { cx } from "../cx";
import { type Locale, useLocale } from "../locale/LocaleProvider";
import { Badge, type BadgeProps } from "./Badge";
import { Button } from "./Button";
import type { ColorOption } from "./ColorSwatches";
import { IconButton } from "./IconButton";
import { Price } from "./Price";
import { ProductCardMedia, type ProductCardImage } from "./ProductCardMedia";
import { Rating } from "./Rating";

export interface ProductCardProps {
  name: string;
  headingLevel?: 2 | 3;
  price: number;
  images?: ProductCardImage[];
  sizes?: string;
  eager?: boolean;
  unoptimized?: boolean;
  href?: string;
  category?: string;
  compareAt?: number;
  /** Badges in priority order; only the first two are drawn. */
  badges?: { tone: BadgeProps["tone"]; label: string }[];
  rating?: { value: number; count?: number };
  colors?: ColorOption[];
  moreColors?: number;
  wished?: boolean;
  onWish?: (wished: boolean) => void;
  wishAction?: ReactNode;
  onAdd?: () => void;
  addAction?: ReactNode;
  addLabel?: string;
  soldOut?: boolean;
  currency?: string;
  locale?: Locale;
}

const MAX_COLORS = 4;
const MAX_BADGES = 2;

export function ProductCard({
  name,
  headingLevel = 3,
  price,
  images = [],
  sizes,
  eager,
  unoptimized,
  href = "#",
  category,
  compareAt,
  badges = [],
  rating,
  colors = [],
  moreColors = 0,
  wished = false,
  onWish,
  wishAction,
  onAdd,
  addAction,
  addLabel,
  soldOut,
  currency,
  locale,
}: ProductCardProps) {
  const { t } = useLocale(locale);
  const Heading = headingLevel === 2 ? "h2" : "h3";

  return (
    <article className="group/card grid content-start gap-3">
      <ProductCardMedia
        images={images}
        href={href}
        locale={locale}
        soldOut={soldOut}
        unoptimized={unoptimized}
        sizes={sizes}
        eager={eager}
      >
        {badges.length > 0 && (
          <div className="pointer-events-none absolute start-3 top-3 flex flex-col items-start gap-1.5">
            {badges.slice(0, MAX_BADGES).map(({ tone, label }) => (
              <Badge key={label} tone={tone}>
                {label}
              </Badge>
            ))}
          </div>
        )}
        {wishAction ? (
          <div className="absolute end-2 top-2">{wishAction}</div>
        ) : (
          onWish && (
            <IconButton
              icon="heart"
              variant="soft"
              size="sm"
              active={wished}
              label={t(wished ? "wishRemove" : "wishAdd")}
              onClick={() => onWish(!wished)}
              className="absolute! end-2 top-2"
            />
          )
        )}
        {addAction ? (
          <div
            className={cx(
              "pointer-events-none absolute inset-x-3 flex justify-end group-focus-within/card:opacity-100 group-hover/card:opacity-100 motion-safe:transition-[opacity,translate] motion-safe:duration-base [@media(hover:hover)]:opacity-0 motion-safe:[@media(hover:hover)]:translate-y-2 motion-safe:group-hover/card:translate-y-0 motion-safe:group-focus-within/card:translate-y-0",
              images.length > 1 ? "bottom-10" : "bottom-3",
            )}
          >
            {addAction}
          </div>
        ) : (
          onAdd &&
          !soldOut && (
            // Touch screens have no hover: there she adds it on the product page.
            <div
              className={cx(
                "absolute inset-x-3 opacity-0 transition duration-base group-focus-within/card:opacity-100 group-hover/card:opacity-100 motion-safe:translate-y-2 motion-safe:group-focus-within/card:translate-y-0 motion-safe:group-hover/card:translate-y-0 [@media(hover:none)]:hidden",
                images.length > 1 ? "bottom-10" : "bottom-3",
              )}
            >
              <Button size="sm" block iconStart="bag" onClick={onAdd}>
                {addLabel ?? t("addToBag")}
              </Button>
            </div>
          )
        )}
      </ProductCardMedia>
      <div className="grid justify-items-start gap-1.5">
        {category && <p className="text-caption font-normal text-ink-muted">{category}</p>}
        <Heading className="text-title">
          <Link
            href={href}
            prefetch={false}
            className="line-clamp-2 text-ink hover:text-accent-text focus-visible:-outline-offset-2"
          >
            {name}
          </Link>
        </Heading>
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
        {colors.length > 0 && <ColorDots colors={colors} locale={locale} moreColors={moreColors} />}
      </div>
    </article>
  );
}

function ColorDots({
  colors,
  locale,
  moreColors,
}: {
  colors: ColorOption[];
  locale?: Locale;
  moreColors: number;
}) {
  const { lang, t, num } = useLocale(locale);
  const names = colors.map(({ name }) => name).join(lang === "ar" ? "، " : ", ");
  const more = Math.max(0, colors.length - MAX_COLORS) + moreColors;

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
