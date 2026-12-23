import type { ReactNode } from "react";
import { cx } from "../cx";
import { Icon } from "./Icon";

export interface FieldProps {
  label?: string;
  hint?: string;
  /** Replaces the hint. */
  error?: string;
}

/** The label above a control and the message below it. */
export function Field({
  id,
  label,
  hint,
  error,
  children,
}: FieldProps & { id: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-1 content-start gap-1.5">
      {label && (
        <label htmlFor={id} className="text-label text-ink">
          {label}
        </label>
      )}
      {children}
      <FieldMessage id={id} hint={hint} error={error} />
    </div>
  );
}

/** The line below a control, or below a group of them. */
export function FieldMessage({ id, hint, error }: Omit<FieldProps, "label"> & { id: string }) {
  if (!error && !hint) return null;
  return (
    <p
      id={messageId(id)}
      className={cx(
        "flex items-center gap-1 text-body-sm",
        error ? "text-danger" : "text-ink-muted",
      )}
    >
      {error && <Icon name="alert" size={16} />}
      {error || hint}
    </p>
  );
}

const messageId = (id: string) => `${id}-message`;

/** Connects the control with its message. Without one, the control keeps its own attributes. */
export function fieldAria(id: string, { hint, error }: FieldProps) {
  return {
    ...(error && { "aria-invalid": true }),
    ...((error || hint) && { "aria-describedby": messageId(id) }),
  };
}

/** The frame around an input or a select. */
export const fieldBox = (error?: string) =>
  cx(
    "relative flex h-12 items-center gap-2 rounded-sm border-[1.5px] bg-surface-raised px-4 text-ink-subtle shadow-xs transition-colors",
    "focus-within:border-focus focus-within:outline-2 focus-within:outline-offset-1 focus-within:outline-focus",
    // Not has-disabled: a select's placeholder is a disabled option.
    "has-[input:disabled,select:disabled]:bg-surface-sunken has-[input:disabled,select:disabled]:opacity-60",
    error ? "border-danger" : "border-line-strong",
  );
