import { type InputHTMLAttributes, type ReactNode, useId } from "react";
import { cx } from "../cx";
import { Icon } from "./Icon";

export interface CheckboxProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "type"> {
  label: ReactNode;
  description?: ReactNode;
}

export function Checkbox({ id, label, description, className, ...rest }: CheckboxProps) {
  const ownId = useId();
  const inputId = id ?? ownId;

  return (
    <div className={cx("relative inline-flex items-start gap-3 text-body", className)}>
      <input
        {...rest}
        id={inputId}
        type="checkbox"
        aria-describedby={description ? `${inputId}-description` : undefined}
        className="peer mt-px size-5.5 flex-none cursor-pointer appearance-none rounded-xs border-[1.5px] border-line-strong bg-surface-raised checked:border-secondary checked:bg-secondary disabled:cursor-not-allowed disabled:opacity-45"
      />
      <Icon
        name="check"
        size={14}
        className="pointer-events-none absolute start-1 top-1.25 hidden text-on-secondary peer-checked:block"
      />
      <div>
        <label htmlFor={inputId} className="cursor-pointer">
          {label}
        </label>
        {description && (
          <p id={`${inputId}-description`} className="text-body-sm text-ink-muted">
            {description}
          </p>
        )}
      </div>
    </div>
  );
}
