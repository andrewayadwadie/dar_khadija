import { cx } from "@dar-khadija/ui";
import type { ReactNode } from "react";

export interface CardProps {
  title?: string;
  /** Beside the title. */
  action?: ReactNode;
  className?: string;
  children: ReactNode;
}

export function Card({ title, action, className, children }: CardProps) {
  return (
    <section
      className={cx(
        "flex flex-col gap-4 rounded-lg border border-line bg-surface-raised p-5 lg:p-6",
        className,
      )}
    >
      {title && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-heading-3 text-ink-heading">{title}</h2>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}
