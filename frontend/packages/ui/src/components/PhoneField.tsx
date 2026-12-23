"use client";

import { type InputHTMLAttributes, type Ref, useId } from "react";
import { cx } from "../cx";
import { onlyDigits } from "./CodeInput";
import { Field, fieldAria, fieldBox, type FieldProps } from "./Field";

export interface PhoneFieldProps
  extends
    Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "dir" | "value" | "onChange">,
    FieldProps {
  value: string;
  /** Digits only, in Latin form, and without the zero or the country code once the number is complete. */
  onChange: (value: string) => void;
  ref?: Ref<HTMLInputElement>;
}

/** What she may type or paste before the ten digits of an Egyptian mobile. */
const PREFIX = /^(?:0020|20|0)(?=1[0125]\d{8}$)/;

/** An Egyptian mobile number. The country code stands before it, so she types it as she always does. */
export function PhoneField({
  id,
  label,
  hint,
  error,
  value,
  onChange,
  className,
  ...rest
}: PhoneFieldProps) {
  const ownId = useId();
  const inputId = id ?? ownId;

  return (
    <Field id={inputId} label={label} hint={hint} error={error}>
      <div dir="ltr" className={cx(fieldBox(error), className)}>
        <span className="border-e border-line pe-3 text-body text-ink-muted">+20</span>
        <input
          autoComplete="tel-national"
          {...rest}
          {...fieldAria(inputId, { hint, error })}
          id={inputId}
          type="tel"
          dir="ltr"
          value={value}
          onChange={(event) => onChange(onlyDigits(event.target.value).replace(PREFIX, ""))}
          className="h-full min-w-0 flex-1 bg-transparent text-body text-ink outline-none placeholder:text-ink-subtle"
        />
      </div>
    </Field>
  );
}
