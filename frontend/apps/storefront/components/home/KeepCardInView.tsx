"use client";

import type { FocusEvent, ReactNode } from "react";

function showFocusedCard({ target }: FocusEvent<HTMLDivElement>) {
  if (!target.matches(":focus-visible")) return;
  const row = target.closest("ul");
  if (!row) return;

  const control = target.getBoundingClientRect();
  const viewport = row.getBoundingClientRect();
  // Native focus scrolling can leave the peek of the next card in view,
  // with its link still clipped by snap. Align that card inside the row.
  if (
    control.left < viewport.left ||
    control.right > viewport.right ||
    control.top < 0 ||
    control.bottom > window.innerHeight
  ) {
    target.scrollIntoView({ block: "nearest", inline: "center", behavior: "instant" });
  }
}

export function KeepCardInView({ children }: { children: ReactNode }) {
  return (
    <div className="contents" onFocus={showFocusedCard}>
      {children}
    </div>
  );
}
