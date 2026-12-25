import { formatNumber, type Locale } from "@dar-khadija/i18n";
import { cx } from "../cx";
import { Icon } from "./Icon";

export interface RatingBarsProps {
  /** How many gave 1, 2, 3, 4 and 5 stars, in this order. */
  stars: readonly number[];
  /** Says a row in one sentence, for screen readers. */
  rowName: (stars: number, count: number) => string;
  locale: Locale;
  className?: string;
}

/** How the ratings are spread, the five stars first. It has no browser part, so a page can draw it on the server. */
export function RatingBars({ stars, rowName, locale, className }: RatingBarsProps) {
  const total = stars.reduce((sum, count) => sum + count, 0);

  return (
    <ul
      className={cx(
        "grid grid-cols-[auto_minmax(0,1fr)_auto] gap-x-3 gap-y-1.5 text-body-sm text-ink-muted tabular-nums",
        className,
      )}
    >
      {stars
        .map((count, index) => ({ count, value: index + 1 }))
        .reverse()
        .map(({ count, value }) => (
          <li key={value} className="relative col-span-full grid grid-cols-subgrid items-center">
            <span className="sr-only">{rowName(value, count)}</span>
            <span aria-hidden="true" className="inline-flex items-center gap-1">
              {/* As wide for every number, so the stars stand in one line. */}
              <span className="w-2.5 text-center">{formatNumber(value, locale)}</span>
              <Icon name="star" size={16} filled className="text-warning" />
            </span>
            <span aria-hidden="true" className="h-1.5 overflow-hidden rounded-pill bg-line">
              <span
                data-bar
                style={{ inlineSize: `${total ? (count / total) * 100 : 0}%` }}
                className="block h-full rounded-pill bg-warning"
              />
            </span>
            <span aria-hidden="true" className="text-end">
              {formatNumber(count, locale)}
            </span>
          </li>
        ))}
    </ul>
  );
}
