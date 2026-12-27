"use client";

import { useId } from "react";
import { cx } from "../cx";
import { useLocale } from "../locale/LocaleProvider";
import { useControlled } from "../use-controlled";
import { Picker } from "./Picker";

export interface ColorOption {
  name: string;
  value?: string;
  /** The product's own colour, from the catalogue. */
  hex: string;
  disabled?: boolean;
  /** Faded and struck through like a disabled one, and still hers to choose. */
  soldOut?: boolean;
}

export interface ColorSwatchesProps {
  colors: ColorOption[];
  value?: string;
  defaultValue?: string;
  onChange?: (name: string) => void;
  label?: string;
  /** Added to the name of a disabled colour for screen readers, for example "نفدت الكمية". */
  disabledLabel?: string;
  /** The same for a sold-out one. */
  soldOutLabel?: string;
  size?: "sm" | "md";
}

export function ColorSwatches({
  colors,
  value,
  defaultValue = colors[0]?.value ?? colors[0]?.name ?? "",
  onChange,
  label,
  disabledLabel,
  soldOutLabel,
  size = "md",
}: ColorSwatchesProps) {
  const { t } = useLocale();
  const group = useId();
  const [selected, select] = useControlled(value, defaultValue, onChange);
  const small = size === "sm";
  const displayed = colors.find((color) => (color.value ?? color.name) === selected)?.name;

  return (
    <Picker label={label} name={t("colour")} value={displayed}>
      {colors.map(({ name, value = name, hex, disabled, soldOut }) => {
        const reason = disabled ? disabledLabel : soldOut && soldOutLabel;
        const struck = disabled || soldOut;
        return (
          <label
            key={value}
            title={name}
            className={cx("relative grid place-items-center", small ? "size-7.5" : "size-10")}
          >
            <input
              type="radio"
              name={group}
              value={value}
              aria-label={reason ? `${name}, ${reason}` : name}
              checked={value === selected}
              disabled={disabled}
              data-sold-out={soldOut || undefined}
              onChange={() => select(value)}
              className="peer absolute inset-0 size-full cursor-pointer appearance-none rounded-pill border-2 border-transparent checked:border-ink disabled:cursor-not-allowed"
            />
            <span
              style={{ background: hex }}
              className={cx(
                "pointer-events-none rounded-pill inset-ring inset-ring-line-strong",
                struck && "opacity-35",
                small ? "size-5.5" : "size-7.5",
              )}
            />
            {/* A sold-out colour keeps its place, faded and struck through, so it is not told by colour alone. */}
            {struck && (
              <span
                aria-hidden
                className={cx(
                  "pointer-events-none absolute h-0.5 -rotate-45 rounded-pill bg-ink-muted",
                  small ? "w-6" : "w-8",
                )}
              />
            )}
          </label>
        );
      })}
    </Picker>
  );
}
