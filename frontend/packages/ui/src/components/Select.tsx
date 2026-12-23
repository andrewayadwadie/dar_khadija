import { type Ref, type SelectHTMLAttributes, useId } from "react";
import { cx } from "../cx";
import { Field, fieldAria, fieldBox, type FieldProps } from "./Field";
import { Icon } from "./Icon";

export interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement>, FieldProps {
  /** Shown until something is chosen. */
  placeholder?: string;
  options: (string | { value: string; label: string })[];
  ref?: Ref<HTMLSelectElement>;
}

export function Select({
  id,
  label,
  hint,
  error,
  placeholder,
  options,
  value,
  defaultValue,
  className,
  ...rest
}: SelectProps) {
  const ownId = useId();
  const selectId = id ?? ownId;
  // Without this the browser skips the placeholder and starts on the first real option.
  const initial = defaultValue ?? (placeholder && value === undefined ? "" : undefined);

  return (
    <Field id={selectId} label={label} hint={hint} error={error}>
      <div className={cx(fieldBox(error), "px-0!", className)}>
        <select
          {...rest}
          {...fieldAria(selectId, { hint, error })}
          id={selectId}
          value={value}
          defaultValue={initial}
          className="h-full min-w-0 flex-1 cursor-pointer appearance-none bg-transparent ps-4 pe-11 text-body text-ink outline-none"
        >
          {placeholder && (
            <option value="" disabled>
              {placeholder}
            </option>
          )}
          {options.map((option) => {
            const item = typeof option === "string" ? { value: option, label: option } : option;
            return (
              <option key={item.value} value={item.value} className="bg-surface-raised text-ink">
                {item.label}
              </option>
            );
          })}
        </select>
        <Icon
          name="chevron-down"
          size={18}
          className="pointer-events-none absolute end-4 text-ink-muted"
        />
      </div>
    </Field>
  );
}
