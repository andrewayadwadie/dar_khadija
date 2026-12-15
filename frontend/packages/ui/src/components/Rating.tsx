"use client";

import { type Locale, useLocale } from "../locale/LocaleProvider";
import { Icon } from "./Icon";

export interface RatingProps {
  value: number;
  /** How many reviews it is based on. */
  count?: number;
  size?: number;
  label?: string;
  locale?: Locale;
}

const MAX = 5;

export function Rating({ value, count, size = 16, label, locale }: RatingProps) {
  const { t, num } = useLocale(locale);
  const stars = Math.min(MAX, Math.max(0, value));
  const total = count === undefined ? "" : `(${num(count)})`;
  const name = `${num(stars, { maximumFractionDigits: 1 })} ${t("outOf")} ${num(MAX)} ${total}`;

  return (
    <span
      role="img"
      aria-label={label ?? name.trim()}
      className="inline-flex items-center gap-1 text-body-sm text-ink-muted"
    >
      <span className="inline-flex text-line-strong">
        {Array.from({ length: MAX }, (_, index) => (
          <span key={index} className="relative leading-none">
            <Icon name="star" size={size} />
            <span
              className="absolute start-0 top-0 flex h-full overflow-hidden text-warning"
              style={{ width: `${Math.min(1, Math.max(0, stars - index)) * 100}%` }}
            >
              <Icon name="star" size={size} filled />
            </span>
          </span>
        ))}
      </span>
      {total && <span>{total}</span>}
    </span>
  );
}
