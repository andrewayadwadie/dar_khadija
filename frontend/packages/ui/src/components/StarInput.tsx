"use client";

import { type KeyboardEvent, type Ref, useId, useState } from "react";
import { cx } from "../cx";
import { type Locale, useLocale } from "../locale/LocaleProvider";
import { FieldMessage, fieldAria } from "./Field";
import { Icon } from "./Icon";

export interface StarInputProps {
  label: string;
  /** What 1, 2, 3, 4 and 5 stars are called, in this order. */
  names: readonly string[];
  /** 0 until she has chosen. */
  value: number;
  onChange: (stars: number) => void;
  error?: string;
  /** Points at the first star, which takes the focus when none is chosen. */
  ref?: Ref<HTMLInputElement>;
  locale?: Locale;
}

/** Gives 1 to 5 stars. They are radio buttons, so one Tab reaches them and the arrows choose. */
export function StarInput({ label, names, value, onChange, error, ref, locale }: StarInputProps) {
  const { dir } = useLocale(locale);
  const id = useId();
  /** The star under the mouse. A finger has none: it would stay behind after the tap. */
  const [pointed, setPointed] = useState(0);
  const filled = pointed || value;

  /** Browsers disagree on what the side arrows do from right to left. Here they follow the eye. */
  function move(event: KeyboardEvent<HTMLInputElement>, index: number) {
    const forward = dir === "rtl" ? "ArrowLeft" : "ArrowRight";
    const back = dir === "rtl" ? "ArrowRight" : "ArrowLeft";
    const step = { [forward]: 1, ArrowDown: 1, [back]: -1, ArrowUp: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const next = (index + step + names.length) % names.length;
    event.currentTarget.closest("fieldset")?.querySelectorAll("input")[next]?.focus();
    onChange(next + 1);
  }

  return (
    <fieldset role="radiogroup" {...fieldAria(id, { error })}>
      <legend className="mb-1.5 text-label text-ink">{label}</legend>
      <div className="grid gap-1.5">
        <div className="flex flex-wrap items-center gap-x-3">
          {/* The first star's drawing starts where the label above it does. */}
          <div className="-ms-1.5 flex">
            {names.map((name, index) => (
              <label
                key={index}
                data-star={index < filled ? "on" : "off"}
                onPointerEnter={({ pointerType }) => {
                  if (pointerType === "mouse") setPointed(index + 1);
                }}
                onPointerLeave={() => setPointed(0)}
                className={cx(
                  "relative grid size-11 cursor-pointer place-items-center rounded-xs transition-colors duration-fast",
                  "has-focus-visible:outline-2 has-focus-visible:-outline-offset-2 has-focus-visible:outline-focus",
                  index < filled ? "text-warning" : "text-line-strong",
                )}
              >
                <input
                  ref={index === 0 ? ref : undefined}
                  type="radio"
                  name={id}
                  value={index + 1}
                  checked={value === index + 1}
                  onChange={() => onChange(index + 1)}
                  onKeyDown={(event) => move(event, index)}
                  className="absolute inset-0 size-full cursor-pointer opacity-0"
                />
                <Icon name="star" size={32} filled={index < filled} />
                <span className="sr-only">{name}</span>
              </label>
            ))}
          </div>
          {/* So colour is not the only sign. The radio's own name already says it aloud. */}
          <span aria-hidden className="text-body-sm text-ink-muted">
            {names[filled - 1]}
          </span>
        </div>
        <FieldMessage id={id} error={error} />
      </div>
    </fieldset>
  );
}
