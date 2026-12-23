"use client";

import { type KeyboardEvent, type Ref, useId } from "react";
import { cx } from "../cx";
import { type Locale, useLocale } from "../locale/LocaleProvider";
import { FieldMessage, fieldAria } from "./Field";

export interface SegmentedControlProps<T extends string> {
  label: string;
  options: { value: T; label: string }[];
  /** Empty until she has chosen. */
  value: T | "";
  onChange: (value: T) => void;
  error?: string;
  /** Points at the first option, which takes the focus when something is wrong. */
  ref?: Ref<HTMLInputElement>;
  locale?: Locale;
}

/** A choice of a few, all in view. They are radio buttons, so one Tab reaches them and the arrows choose. */
export function SegmentedControl<T extends string>({
  label,
  options,
  value,
  onChange,
  error,
  ref,
  locale,
}: SegmentedControlProps<T>) {
  const { dir } = useLocale(locale);
  const id = useId();

  /** Browsers disagree on what the side arrows do from right to left. Here they follow the eye. */
  function move(event: KeyboardEvent<HTMLInputElement>, index: number) {
    const forward = dir === "rtl" ? "ArrowLeft" : "ArrowRight";
    const back = dir === "rtl" ? "ArrowRight" : "ArrowLeft";
    const step = { [forward]: 1, ArrowDown: 1, [back]: -1, ArrowUp: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const next = (index + step + options.length) % options.length;
    const radios = event.currentTarget.closest("fieldset")?.querySelectorAll("input");
    radios?.[next]?.focus();
    const option = options[next];
    if (option) onChange(option.value);
  }

  return (
    <fieldset role="radiogroup" {...fieldAria(id, { error })}>
      <legend className="mb-1.5 text-label text-ink">{label}</legend>
      <div className="grid gap-1.5">
        <div className="flex gap-2">
          {options.map((option, index) => (
            <label
              key={option.value}
              className={cx(
                "relative grid h-12 min-w-0 flex-1 cursor-pointer place-items-center rounded-sm border-[1.5px] bg-surface-raised px-4 text-body text-ink shadow-xs transition-colors",
                "has-checked:border-secondary has-checked:bg-surface-brand has-checked:font-semibold",
                "has-focus-visible:outline-2 has-focus-visible:outline-offset-1 has-focus-visible:outline-focus",
                error ? "border-danger" : "border-line-strong",
              )}
            >
              <input
                ref={index === 0 ? ref : undefined}
                type="radio"
                name={id}
                value={option.value}
                checked={value === option.value}
                onChange={() => onChange(option.value)}
                onKeyDown={(event) => move(event, index)}
                className="absolute inset-0 size-full cursor-pointer opacity-0"
              />
              {option.label}
            </label>
          ))}
        </div>
        <FieldMessage id={id} error={error} />
      </div>
    </fieldset>
  );
}
