"use client";

import { type ReactNode, useEffect, useRef } from "react";
import { cx } from "../cx";

export interface StickyActionBarProps {
  /** Shown when true. Keep it rendered and switch `open`, so it can slide. */
  open: boolean;
  /** The name of its region ("إضافة سريعة إلى الحقيبة"). */
  label: string;
  children: ReactNode;
  /** For example `md:hidden` to keep it to phones. */
  className?: string;
}

/** The custom property that tells floating parts and scrolling how much room the open bar takes. */
export const STICKY_BAR_SPACE = "--sticky-bar-space";

/**
 * A bar fixed at the block end of the screen that repeats one action when its original is out of view
 * (the product page's Add to bag on phones). It slides in with `transform` only, or fades under reduced
 * motion, and leaves the safe area clear. While it is closed it is inert: no tab stop, nothing read out.
 * While it is open it sets `--sticky-bar-space` on the page, so the WhatsApp button and focused fields
 * stay above it; a control that already has the keyboard's focus under it is scrolled clear.
 */
export function StickyActionBar({ open, label, children, className }: StickyActionBarProps) {
  const bar = useRef<HTMLElement>(null);

  useEffect(() => {
    const element = bar.current;
    const root = document.documentElement;
    if (!open || !element) return;
    const measure = () => root.style.setProperty(STICKY_BAR_SPACE, `${element.offsetHeight}px`);
    measure();
    // One Tab can scroll the original button away and open the bar over the control it just reached.
    const focused = document.activeElement;
    if (
      focused?.matches(":focus-visible") &&
      !element.contains(focused) &&
      element.offsetHeight > 0 &&
      focused.getBoundingClientRect().bottom > innerHeight - element.offsetHeight
    )
      focused.scrollIntoView({ block: "nearest", inline: "nearest" });
    // Display none from a breakpoint up measures 0, so nothing makes room on wider screens.
    const observer =
      typeof ResizeObserver === "undefined" ? undefined : new ResizeObserver(measure);
    observer?.observe(element);
    return () => {
      observer?.disconnect();
      root.style.removeProperty(STICKY_BAR_SPACE);
    };
  }, [open]);

  return (
    <section
      ref={bar}
      aria-label={label}
      aria-hidden={open ? undefined : true}
      inert={!open}
      data-open={open || undefined}
      className={cx(
        "fixed inset-x-0 bottom-0 z-sticky border-t border-line bg-surface-raised px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] shadow-lg transition duration-drawer ease-out motion-reduce:duration-fast",
        open
          ? "translate-y-0 opacity-100"
          : "pointer-events-none motion-safe:translate-y-[calc(100%+1px)] motion-reduce:opacity-0",
        className,
      )}
    >
      <div className="mx-auto flex max-w-max items-center gap-3">{children}</div>
    </section>
  );
}
