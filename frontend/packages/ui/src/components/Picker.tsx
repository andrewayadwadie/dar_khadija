import type { ReactNode } from "react";

export interface PickerProps {
  label?: string;
  /** Read out when there is no label to see. */
  name: string;
  value?: string;
  children: ReactNode;
  action?: ReactNode;
}

/** A group of radio buttons with the choice next to its title. */
export function Picker({ label, name, value, children, action }: PickerProps) {
  return (
    <fieldset aria-label={label ? undefined : name} className="grid min-w-0 gap-3">
      {label && (
        <legend className="mb-3 text-label text-ink">
          {label}
          {value && (
            <span className="font-normal text-ink-muted">
              : <bdi>{value}</bdi>
            </span>
          )}
        </legend>
      )}
      <div className="flex flex-wrap gap-2">{children}</div>
      {action && <div className="text-body-sm">{action}</div>}
    </fieldset>
  );
}
