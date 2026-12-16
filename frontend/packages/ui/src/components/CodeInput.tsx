"use client";

import { type InputHTMLAttributes, type Ref, useId } from "react";
import { cx } from "../cx";
import { Field, fieldAria, type FieldProps } from "./Field";

export interface CodeInputProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "value" | "onChange">, FieldProps {
  value: string;
  /** Digits only, in Latin form. */
  onChange: (value: string) => void;
  length?: number;
  ref?: Ref<HTMLInputElement>;
}

const ARABIC_ZERO = "٠".charCodeAt(0);
const PERSIAN_ZERO = "۰".charCodeAt(0);

/** Arabic keyboards write ٤٨٢, and people paste "482 913". */
export const onlyDigits = (text: string) =>
  text
    .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - ARABIC_ZERO))
    .replace(/[۰-۹]/g, (digit) => String(digit.charCodeAt(0) - PERSIAN_ZERO))
    .replace(/\D/g, "");

/**
 * A code of a few digits. The boxes are only drawn: there is one real input over them, so pasting,
 * filling in from a message and screen readers work as in any other field.
 */
export function CodeInput({
  id,
  label,
  hint,
  error,
  value,
  onChange,
  length = 6,
  className,
  ...rest
}: CodeInputProps) {
  const ownId = useId();
  const inputId = id ?? ownId;
  const next = Math.min(value.length, length - 1);

  return (
    <Field id={inputId} label={label} hint={hint} error={error}>
      <div dir="ltr" className={cx("group/code relative", className)}>
        <input
          inputMode="numeric"
          autoComplete="one-time-code"
          {...rest}
          {...fieldAria(inputId, { hint, error })}
          id={inputId}
          type="text"
          value={value}
          onChange={(event) => onChange(onlyDigits(event.target.value).slice(0, length))}
          // The caret cannot be seen, so typing always continues at the end.
          onSelect={({ currentTarget: input }) => {
            const end = input.value.length;
            if (input.selectionStart === input.selectionEnd && input.selectionEnd !== end) {
              input.setSelectionRange(end, end);
            }
          }}
          className="absolute inset-0 z-1 size-full cursor-text opacity-0"
        />
        <div aria-hidden className="flex gap-2.5">
          {Array.from({ length }, (_, index) => (
            <span
              key={index}
              className={cx(
                "grid h-15 min-w-0 flex-1 place-items-center rounded-sm border-[1.5px] bg-surface-raised text-price-lg text-ink",
                error ? "border-danger" : "border-line-strong",
                index === next &&
                  "group-focus-within/code:border-focus group-focus-within/code:outline-2 group-focus-within/code:outline-focus",
              )}
            >
              {value[index]}
            </span>
          ))}
        </div>
      </div>
    </Field>
  );
}
