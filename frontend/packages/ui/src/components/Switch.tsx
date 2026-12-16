import { type InputHTMLAttributes, type ReactNode, useId } from "react";
import { cx } from "../cx";

export interface SwitchProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "role"> {
  label: ReactNode;
  description?: ReactNode;
}

/** For a setting that is on or off. The text comes first, the switch at the inline end. */
export function Switch({ id, label, description, className, ...rest }: SwitchProps) {
  const ownId = useId();
  const inputId = id ?? ownId;

  return (
    <div className={cx("flex items-center justify-between gap-4", className)}>
      <div className="min-w-0">
        <label htmlFor={inputId} className="cursor-pointer text-title text-ink">
          {label}
        </label>
        {description && (
          <p id={`${inputId}-description`} className="text-body-sm text-ink-muted">
            {description}
          </p>
        )}
      </div>
      <input
        {...rest}
        id={inputId}
        type="checkbox"
        role="switch"
        aria-describedby={description ? `${inputId}-description` : undefined}
        className={cx(
          "relative h-7.5 w-13 flex-none cursor-pointer appearance-none rounded-pill bg-line-strong transition-colors checked:bg-secondary disabled:cursor-not-allowed disabled:opacity-45",
          "before:absolute before:start-0.75 before:top-0.75 before:size-6 before:rounded-full before:bg-surface-raised before:shadow-xs before:transition-[translate] before:content-['']",
          "checked:before:translate-x-5.5 rtl:checked:before:-translate-x-5.5",
        )}
      />
    </div>
  );
}
