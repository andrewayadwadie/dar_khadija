import { cx } from "@dar-khadija/ui";
import type { ReactNode } from "react";

export interface CardProps {
  title?: string;
  /** Below the title. */
  lead?: string;
  /** Beside the title. */
  action?: ReactNode;
  className?: string;
  children: ReactNode;
}

export function Card({ title, lead, action, className, children }: CardProps) {
  return (
    <section
      className={cx(
        "flex flex-col gap-4 rounded-lg border border-line bg-surface-raised p-5 lg:p-6",
        className,
      )}
    >
      {title && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="grid gap-0.5">
            <h2 className="font-display text-heading-3 text-ink-heading">{title}</h2>
            {lead && <p className="text-body-sm text-ink-muted">{lead}</p>}
          </div>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}
