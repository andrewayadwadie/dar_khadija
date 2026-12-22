"use client";

import { cx } from "../cx";
import { type Locale, useLocale } from "../locale/LocaleProvider";

export interface PriceRangeProps {
  /** Whole pounds. */
  min: number;
  max: number;
  /** The chosen lowest and highest price. */
  value: readonly [number, number];
  onChange: (value: [number, number]) => void;
  /** Names the pair for screen readers. */
  label: string;
  /** Such as "من" and "إلى". */
  minLabel: string;
  maxLabel: string;
  locale?: Locale;
}

const thumb = [
  "[&::-webkit-slider-thumb]:pointer-events-auto [&::-webkit-slider-thumb]:size-6 [&::-webkit-slider-thumb]:cursor-grab [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-pill [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-secondary [&::-webkit-slider-thumb]:bg-surface-raised [&::-webkit-slider-thumb]:shadow-sm",
  "[&::-moz-range-thumb]:pointer-events-auto [&::-moz-range-thumb]:size-5 [&::-moz-range-thumb]:cursor-grab [&::-moz-range-thumb]:rounded-pill [&::-moz-range-thumb]:border-2 [&::-moz-range-thumb]:border-secondary [&::-moz-range-thumb]:bg-surface-raised",
  "focus-visible:outline-none focus-visible:[&::-webkit-slider-thumb]:outline-2 focus-visible:[&::-webkit-slider-thumb]:outline-offset-2 focus-visible:[&::-webkit-slider-thumb]:outline-focus focus-visible:[&::-moz-range-thumb]:outline-2 focus-visible:[&::-moz-range-thumb]:outline-offset-2 focus-visible:[&::-moz-range-thumb]:outline-focus",
];

/**
 * A lowest and a highest price on one line: two native range fields, so the keyboard, touch and screen
 * readers work as on any slider. The browser mirrors both in Arabic. The thumbs meet but never cross.
 */
export function PriceRange({
  min,
  max,
  value,
  onChange,
  label,
  minLabel,
  maxLabel,
  locale,
}: PriceRangeProps) {
  const { money } = useLocale(locale);
  const within = (price: number) => Math.min(max, Math.max(min, price));
  const low = Math.min(within(value[0]), within(value[1]));
  const high = within(value[1]);
  const share = (price: number) => (max > min ? ((price - min) / (max - min)) * 100 : 0);

  const field = (name: "min" | "max") => {
    const isMin = name === "min";
    return (
      <input
        type="range"
        min={min}
        max={max}
        step={1}
        value={isMin ? low : high}
        aria-label={isMin ? minLabel : maxLabel}
        aria-valuetext={money(isMin ? low : high)}
        onChange={(event) => {
          const price = Number(event.target.value);
          onChange(isMin ? [Math.min(price, high), high] : [low, Math.max(price, low)]);
        }}
        className={cx(
          "pointer-events-none absolute inset-0 size-full appearance-none bg-transparent",
          // Where the two meet at the far end, the lower one must stay in reach.
          isMin && share(low) > 50 && "z-1",
          ...thumb,
        )}
      />
    );
  };

  return (
    <div role="group" aria-label={label} className="grid gap-2">
      <div className="flex items-baseline justify-between gap-4 text-body-sm text-ink-muted">
        {(["min", "max"] as const).map((name) => (
          // The sliders read their own values out.
          <span key={name} aria-hidden>
            {name === "min" ? minLabel : maxLabel}{" "}
            <bdi className="font-semibold text-ink tabular-nums">
              {money(name === "min" ? low : high)}
            </bdi>
          </span>
        ))}
      </div>
      <div className="relative h-11">
        <span
          aria-hidden
          className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 rounded-pill bg-line-strong"
        />
        <span
          aria-hidden
          className="absolute top-1/2 h-1 -translate-y-1/2 rounded-pill bg-secondary"
          style={{ insetInlineStart: `${share(low)}%`, insetInlineEnd: `${100 - share(high)}%` }}
        />
        {field("min")}
        {field("max")}
      </div>
    </div>
  );
}
