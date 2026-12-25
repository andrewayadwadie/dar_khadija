"use client";

import { X } from "lucide-react";
import type { ButtonHTMLAttributes, ReactNode } from "react";

/** What can be done with the rows that are ticked. It stays in sight under a long table. */
export function SelectionBar({
  label,
  count,
  more,
  clearLabel,
  onClear,
  children,
}: {
  label: string;
  /** How many are ticked, read out as it changes. */
  count: string;
  /** Beside the count, such as "select all that match". */
  more?: ReactNode;
  clearLabel: string;
  onClear: () => void;
  /** `BarButton`s. */
  children: ReactNode;
}) {
  return (
    <section
      aria-label={label}
      className="sticky bottom-4 z-10 flex flex-wrap items-center gap-x-4 gap-y-3 rounded-lg bg-secondary px-5 py-3 text-on-secondary shadow-md"
    >
      <p role="status" className="text-label font-semibold">
        {count}
      </p>
      {more}
      <div className="flex flex-wrap gap-2 md:ms-auto">
        {children}
        <button
          type="button"
          aria-label={clearLabel}
          title={clearLabel}
          onClick={onClear}
          className="grid size-9 place-items-center rounded-full bg-on-secondary/15 hover:bg-on-secondary/25 focus-visible:outline-2 focus-visible:outline-on-secondary"
        >
          <X size={18} aria-hidden />
        </button>
      </div>
    </section>
  );
}

export function BarButton({
  icon,
  children,
  ...rest
}: { icon: ReactNode; children: string } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      {...rest}
      className="inline-flex h-9 items-center gap-1.5 rounded-pill border border-on-secondary/40 px-4 text-body-sm hover:bg-on-secondary/10 focus-visible:outline-2 focus-visible:outline-on-secondary disabled:opacity-60 [&_svg]:flex-none"
    >
      <span aria-hidden className="contents">
        {icon}
      </span>
      {children}
    </button>
  );
}
