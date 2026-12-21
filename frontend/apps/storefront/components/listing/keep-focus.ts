"use client";

import { useEffect } from "react";

/** The control that changed the list, and when, so a stale mark never moves the focus later. */
let mark: { id: string; at: number } | null = null;
const FRESH_MS = 10_000;

/**
 * A new sort or chip draws the page again, and the shop template mounts it anew, so the control the
 * shopper used would lose the focus. `keep(id)` marks it before the change; once the new page is mounted
 * the element with that id takes the focus back, without moving the page. Only a newly mounted control
 * reads the mark.
 */
export function useKeepFocus() {
  useEffect(() => {
    if (!mark) return;
    const { id, at } = mark;
    if (Date.now() - at > FRESH_MS) {
      mark = null;
      return;
    }
    const element = document.getElementById(id);
    if (!element) return;
    mark = null;
    element.focus({ preventScroll: true });
  }, []);

  return (id: string) => {
    mark = { id, at: Date.now() };
  };
}
