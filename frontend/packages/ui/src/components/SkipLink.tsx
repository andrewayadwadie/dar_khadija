import type { ReactNode } from "react";

/** The first link of a page. Keyboard users jump with it to <main id="content">. */
export function SkipLink({ children }: { children: ReactNode }) {
  return (
    <a
      href="#content"
      className="sr-only z-toast rounded-pill bg-surface-raised px-5 py-3 font-semibold text-ink focus:not-sr-only focus:fixed focus:start-4 focus:top-4"
    >
      {children}
    </a>
  );
}
