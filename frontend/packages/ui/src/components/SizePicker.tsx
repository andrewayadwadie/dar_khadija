"use client";

import { type ReactNode, useId } from "react";
import { useLocale } from "../locale/LocaleProvider";
import { useControlled } from "../use-controlled";
import { Picker } from "./Picker";

export interface SizePickerProps {
  sizes: (string | { label: string; disabled?: boolean })[];
  value?: string;
  defaultValue?: string;
  onChange?: (size: string) => void;
  label?: string;
  /** For example the size guide link. */
  action?: ReactNode;
}

export function SizePicker({
  sizes,
  value,
  defaultValue = "",
  onChange,
  label,
  action,
}: SizePickerProps) {
  const { t } = useLocale();
  const group = useId();
  const [selected, select] = useControlled(value, defaultValue, onChange);

  return (
    <Picker label={label} name={t("size")} value={selected} action={action}>
      {sizes.map((size) => {
        const item = typeof size === "string" ? { label: size } : size;
        return (
          <label key={item.label} className="relative">
            <input
              type="radio"
              name={group}
              value={item.label}
              checked={item.label === selected}
              disabled={item.disabled}
              onChange={() => select(item.label)}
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
