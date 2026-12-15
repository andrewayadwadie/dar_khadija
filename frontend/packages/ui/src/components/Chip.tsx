"use client";

import type { ButtonHTMLAttributes } from "react";
import { cx } from "../cx";
import { type Locale, useLocale } from "../locale/LocaleProvider";
import { Icon } from "./Icon";

export interface ChipProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  selected?: boolean;
  /** Makes it an applied filter, with only a remove button to press. */
  onRemove?: () => void;
  removeLabel?: string;
  locale?: Locale;
}

const base =
  "inline-flex h-9 items-center gap-1.5 rounded-pill border-[1.5px] text-label whitespace-nowrap text-ink transition-colors";
const on = "border-selected bg-selected";

export function Chip({
  selected = false,
  onRemove,
  removeLabel,
  locale,
  className,
  children,
  type = "button",
  ...rest
}: ChipProps) {
  const { t } = useLocale(locale);

  if (onRemove) {
    const what = typeof children === "string" ? ` ${children}` : "";
    return (
      <span className={cx(base, on, "ps-4 pe-1.5", className)}>
        {children}
        <button
          type="button"
          onClick={onRemove}
          aria-label={removeLabel ?? t("remove") + what}
          className="grid size-6 place-items-center rounded-pill hover:bg-surface-raised"
        >
          <Icon name="close" size={14} />
        </button>
      </span>
    );
  }
  return (
    <button
      {...rest}
      type={type}
      aria-pressed={selected}
      className={cx(
        base,
        "px-4 disabled:cursor-not-allowed disabled:opacity-45",
        selected ? on : "border-line-strong bg-surface-raised enabled:hover:bg-surface-sunken",
        className,
      )}
    >
      {selected && <Icon name="check" size={16} />}
      {children}
    </button>
  );
}
