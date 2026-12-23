"use client";

import { type ReactNode, useEffect, useRef } from "react";

/** One subject of an account page. Its title takes the focus when `step` changes, because the step before is gone. */
export function AccountCard({
  title,
  step,
  replacesPage = false,
  children,
}: {
  title: string;
  step?: string;
  /** It came in place of what she pressed, so its title takes the focus at once. */
  replacesPage?: boolean;
  children: ReactNode;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  const shown = useRef(replacesPage ? null : step);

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
