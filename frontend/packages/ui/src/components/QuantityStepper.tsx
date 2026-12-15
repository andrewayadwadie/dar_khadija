"use client";

import { cx } from "../cx";
import { type Locale, useLocale } from "../locale/LocaleProvider";
import { useControlled } from "../use-controlled";
import { Icon } from "./Icon";

export interface QuantityStepperProps {
  value?: number;
  defaultValue?: number;
  onChange?: (quantity: number) => void;
  min?: number;
  max?: number;
  size?: "sm" | "md";
  label?: string;
  locale?: Locale;
}

export function QuantityStepper({
  value,
  min = 1,
  max = 10,
  defaultValue = min,
  onChange,
  size = "md",
  label,
  locale,
}: QuantityStepperProps) {
  const { t, num } = useLocale(locale);
  const [quantity, setQuantity] = useControlled(value, defaultValue, onChange);
  const small = size === "sm";

  const step = (by: 1 | -1) => (
    <button
      type="button"
      aria-label={t(by > 0 ? "increase" : "decrease")}
      disabled={by > 0 ? quantity >= max : quantity <= min}
      onClick={() => setQuantity(Math.min(max, Math.max(min, quantity + by)))}
      className={cx(
        "grid h-full place-items-center rounded-pill text-ink enabled:hover:bg-surface-sunken disabled:cursor-not-allowed disabled:text-ink-subtle disabled:opacity-60",
        small ? "w-8.5" : "w-11",
      )}
    >
      <Icon name={by > 0 ? "plus" : "minus"} size={18} />
    </button>
  );

  return (
    <div
      role="group"
      aria-label={label ?? t("quantity")}
      className={cx(
        "inline-flex items-center rounded-pill border-[1.5px] border-line-strong bg-surface-raised",
        small ? "h-9" : "h-11.5",
      )}
    >
      {step(-1)}
      <output className="min-w-7 text-center font-semibold text-ink tabular-nums">
        {num(quantity)}
      </output>
      {step(1)}
    </div>
  );
}
