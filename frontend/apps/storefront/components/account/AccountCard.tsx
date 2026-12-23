"use client";

import { type ReactNode, useEffect, useRef } from "react";

/** One subject of an account page. Its title takes the focus when `step` changes, because the step before is gone. */
export function AccountCard({
  title,
  step,
  children,
}: {
  title: string;
  step?: string;
  children: ReactNode;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  const shown = useRef(step);

  useEffect(() => {
    if (shown.current === step) return;
    shown.current = step;
    heading.current?.focus();
  }, [step]);

  return (
    <section className="grid gap-5 rounded-lg bg-surface-raised p-5 shadow-sm md:p-8">
      <h2 ref={heading} tabIndex={-1} className="text-title-lg text-ink-heading outline-none">
        {title}
      </h2>
      {children}
    </section>
  );
}
