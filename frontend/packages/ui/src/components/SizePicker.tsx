"use client";

import { type ReactNode, useId } from "react";
import { useLocale } from "../locale/LocaleProvider";
import { useControlled } from "../use-controlled";
import { Picker } from "./Picker";

export interface SizePickerProps {
  sizes: (string | { label: string; value?: string; disabled?: boolean })[];
  value?: string;
  defaultValue?: string;
  onChange?: (size: string) => void;
  label?: string;
  disabledLabel?: string;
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
        return (
          <label key={choice} className="relative">
            <input
              type="radio"
              name={group}
              value={choice}
              checked={choice === selected}
              disabled={item.disabled}
              aria-label={
                item.disabled && disabledLabel ? `${item.label}, ${disabledLabel}` : undefined
              }
              onChange={() => select(choice)}
              className="peer absolute inset-0 size-full cursor-pointer appearance-none rounded-sm disabled:cursor-not-allowed"
            />
            <span
              dir="ltr"
              className="pointer-events-none grid h-11 min-w-13 place-items-center rounded-sm border-[1.5px] border-line-strong px-3 font-medium text-ink peer-checked:border-secondary peer-checked:bg-secondary peer-checked:text-on-secondary peer-enabled:peer-hover:border-ink peer-disabled:border-dashed peer-disabled:text-ink-subtle peer-disabled:line-through"
            >
              {item.label}
            </span>
          </label>
        );
      })}
    </Picker>
  );
}
