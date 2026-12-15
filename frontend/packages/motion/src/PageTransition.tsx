"use client";

import { type ReactNode, ViewTransition } from "react";

/**
 * Cross-fades from page to page, where the browser can. Use it in a template.tsx: a layout stays
 * when the page changes, so there it would never run. The timing is in styles.css.
 */
export function PageTransition({ children }: { children: ReactNode }) {
  return (
    <ViewTransition enter="page" exit="page" default="none">
      {children}
    </ViewTransition>
  );
}
