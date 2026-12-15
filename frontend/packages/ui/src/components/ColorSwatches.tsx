"use client";

import { useId } from "react";
import { cx } from "../cx";
import { useLocale } from "../locale/LocaleProvider";
import { useControlled } from "../use-controlled";
import { Picker } from "./Picker";

export interface ColorOption {
  name: string;
  /** The product's own colour, from the catalogue. */
  hex: string;
  disabled?: boolean;
}

export interface ColorSwatchesProps {
  colors: ColorOption[];
  value?: string;
  defaultValue?: string;
  onChange?: (name: string) => void;
  label?: string;
  size?: "sm" | "md";
}

export function ColorSwatches({
  colors,
  value,
  defaultValue = colors[0]?.name ?? "",
  onChange,
  label,
  size = "md",
}: ColorSwatchesProps) {
  const { t } = useLocale();
  const group = useId();
  const [selected, select] = useControlled(value, defaultValue, onChange);
  const small = size === "sm";

  return (
    <Picker label={label} name={t("colour")} value={selected}>
      {colors.map(({ name, hex, disabled }) => (
        <label
          key={name}
          title={name}
          className={cx("relative grid place-items-center", small ? "size-7.5" : "size-10")}
        >
          <input
            type="radio"
            name={group}
            value={name}
            aria-label={name}
            checked={name === selected}
            disabled={disabled}
            onChange={() => select(name)}
            className="peer absolute inset-0 size-full cursor-pointer appearance-none rounded-pill border-2 border-transparent checked:border-ink disabled:cursor-not-allowed"
          />
          <span
            style={{ background: hex }}
            className={cx(
              "pointer-events-none rounded-pill inset-ring inset-ring-line-strong peer-disabled:opacity-35",
              small ? "size-5.5" : "size-7.5",
            )}
          />
        </label>
      ))}
    </Picker>
  );
}
