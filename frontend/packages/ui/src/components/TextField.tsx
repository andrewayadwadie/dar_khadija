import { type InputHTMLAttributes, type Ref, useId } from "react";
import { cx } from "../cx";
import { Field, fieldAria, fieldBox, type FieldProps } from "./Field";
import { Icon, type IconProps } from "./Icon";

export interface TextFieldProps extends InputHTMLAttributes<HTMLInputElement>, FieldProps {
  iconStart?: IconProps["name"];
  ref?: Ref<HTMLInputElement>;
}

/** Emails, phones, addresses and numbers are typed from left to right, also in Arabic. */
const leftToRight = new Set(["email", "tel", "url", "number", "password"]);

export function TextField({
  id,
  label,
  hint,
  error,
  iconStart,
  type = "text",
  dir = leftToRight.has(type) ? "ltr" : undefined,
  className,
  ...rest
}: TextFieldProps) {
  const ownId = useId();
  const inputId = id ?? ownId;

  return (
    <Field id={inputId} label={label} hint={hint} error={error}>
      <div className={cx(fieldBox(error), className)}>
        {iconStart && <Icon name={iconStart} />}
        <input
          {...rest}
          {...fieldAria(inputId, { hint, error })}
          id={inputId}
          type={type}
          dir={dir}
          className="h-full min-w-0 flex-1 bg-transparent text-body text-ink outline-none placeholder:text-ink-subtle"
        />
      </div>
    </Field>
  );
}
