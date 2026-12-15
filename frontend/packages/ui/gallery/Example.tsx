"use client";

import type { ReactNode } from "react";
import { cx, useLocale } from "../src";
import { samples } from "./sample-data";

export function useSample() {
  const { lang } = useLocale();
  return samples[lang];
}

export function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="grid grid-cols-1 gap-6">
      <h2 className="font-display text-heading-2 text-ink-heading">{title}</h2>
      {children}
    </section>
  );
}

/** One component, under the name it is imported by. */
export function Example({
  name,
  className,
  children,
}: {
  name: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section aria-label={name} className="grid grid-cols-1 gap-3">
      <p className="text-caption text-ink-muted">
        <bdi dir="ltr">{name}</bdi>
      </p>
      <div className={cx("rounded-md border border-line p-4 md:p-6", className)}>{children}</div>
    </section>
  );
}

export const row = "flex flex-wrap items-center gap-4";
