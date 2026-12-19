import { cx } from "@dar-khadija/ui";
import { type ReactNode, useId } from "react";

export interface ChoicesProps<Value extends string> {
  label: string;
  /** Read out, but not shown. */
  hideLabel?: boolean;
  /** One bar with the choice raised, or separate chips. */
  look: "bar" | "chips";
  options: { value: Value; label: string; lang?: string; badge?: ReactNode }[];
  value: Value;
  onChange: (value: Value) => void;
}

const looks = {
  bar: {
    // In a narrow @container (English with two badges needs about 22 rem): one above the other.
    group:
      "flex gap-0.5 rounded-pill bg-surface-sunken p-0.75 @max-[22.5rem]:flex-col @max-[22.5rem]:rounded-lg",
    option:
      "h-8.5 px-4 font-semibold text-ink-muted has-checked:bg-surface-raised has-checked:text-ink has-checked:shadow-xs",
  },
  chips: {
    group: "flex flex-wrap gap-2",
    option:
      "h-11 border-[1.5px] border-line-strong px-4.5 text-ink hover:bg-surface-sunken has-checked:border-selected has-checked:bg-selected",
  },
};

/** One of a few short options. They are radio buttons, so the arrow keys work. */
export function Choices<Value extends string>({
  label,
  hideLabel,
  look,
  options,
  value,
  onChange,
}: ChoicesProps<Value>) {
  const name = useId();

  return (
    <fieldset className="grid gap-1.5">
      <legend className={hideLabel ? "sr-only" : "mb-1.5 text-label text-ink"}>{label}</legend>
      <div className={looks[look].group}>
        {options.map((option) => (
          <label
            key={option.value}
            className={cx(
              "relative inline-flex cursor-pointer items-center gap-2 rounded-pill text-label transition-colors has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-focus",
              looks[look].option,
            )}
          >
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={option.value === value}
              onChange={() => onChange(option.value)}
              className="absolute inset-0 cursor-pointer opacity-0"
            />
            <span lang={option.lang}>{option.label}</span>
            {option.badge}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
