"use client";

import { type ReactNode, useId } from "react";
import { cx } from "../cx";
import { useLocale } from "../locale/LocaleProvider";
import { useControlled } from "../use-controlled";
import { Picker } from "./Picker";

export interface SizePickerProps {
  /** `soldOut`: struck through like a disabled one, and still hers to choose. */
  sizes: (string | { label: string; value?: string; disabled?: boolean; soldOut?: boolean })[];
  value?: string;
  defaultValue?: string;
  onChange?: (size: string) => void;
  label?: string;
  /** Added to the name of a disabled size for screen readers, for example "غير متوفر بهذا اللون". */
  disabledLabel?: string;
  /** The same for a sold-out one, for example "نفدت الكمية". */
  soldOutLabel?: string;
  /** For example the size guide link. */
  action?: ReactNode;
}

export function SizePicker({
  sizes,
  value,
  defaultValue = "",
  onChange,
  label,
  disabledLabel,
  soldOutLabel,
  action,
}: SizePickerProps) {
  const { t } = useLocale();
  const group = useId();
  const [selected, select] = useControlled(value, defaultValue, onChange);

  const options = sizes.map((size) => (typeof size === "string" ? { label: size } : size));
  const displayed = options.find((item) => (item.value ?? item.label) === selected)?.label;

  return (
    <Picker label={label} name={t("size")} value={displayed} action={action}>
      {options.map((item) => {
        const choice = item.value ?? item.label;
        const reason = item.disabled ? disabledLabel : item.soldOut && soldOutLabel;
        return (
          <label key={choice} className="relative">
            <input
              type="radio"
              name={group}
              value={choice}
              checked={choice === selected}
              disabled={item.disabled}
              data-sold-out={item.soldOut || undefined}
              aria-label={reason ? `${item.label}, ${reason}` : undefined}
              onChange={() => select(choice)}
              className="peer absolute inset-0 size-full cursor-pointer appearance-none rounded-sm disabled:cursor-not-allowed"
            />
            <span
              dir="ltr"
              className={cx(
                "pointer-events-none grid h-11 min-w-13 place-items-center rounded-sm border-[1.5px] border-line-strong px-3 font-medium peer-checked:border-secondary peer-checked:bg-secondary peer-checked:text-on-secondary peer-enabled:peer-hover:border-ink",
                item.disabled || item.soldOut
                  ? "border-dashed text-ink-subtle line-through"
                  : "text-ink",
              )}
            >
              {item.label}
            </span>
          </label>
        );
      })}
    </Picker>
  );
}
