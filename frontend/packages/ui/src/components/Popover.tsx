"use client";

import { type ReactNode, type RefObject, useEffectEvent, useLayoutEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { type Locale, useLocale } from "../locale/LocaleProvider";

export interface PopoverProps {
  anchor: RefObject<HTMLElement | null>;
  open: boolean;
  onClose: () => void;
  label: string;
  locale?: Locale;
  children: ReactNode;
}

const gutter = 8;

/** Keep the panel aligned to the trigger's inline edge, using the other edge when it fits better. */
function position(panel: HTMLElement, trigger: HTMLElement, rtl: boolean) {
  const rect = trigger.getBoundingClientRect();
  const width = panel.offsetWidth;
  const height = panel.offsetHeight;
  const start = rtl ? window.innerWidth - rect.right : rect.left;
  const end = start + rect.width - width;
  const maxStart = window.innerWidth - width - gutter;
  const inline = start > maxStart && end >= gutter ? end : start;
  const below = rect.bottom + gutter;
  const above = rect.top - height - gutter;
  const block = below + height > window.innerHeight - gutter && above >= gutter ? above : below;

  panel.style.insetInlineStart = `${Math.max(gutter, Math.min(inline, maxStart))}px`;
  panel.style.insetBlockStart = `${Math.max(gutter, Math.min(block, window.innerHeight - height - gutter))}px`;
}

export function Popover({ anchor, open, onClose, label, locale, children }: PopoverProps) {
  const { dir } = useLocale(locale);
  const ref = useRef<HTMLDivElement>(null);
  const close = useEffectEvent(onClose);

  useLayoutEffect(() => {
    const panel = ref.current;
    const trigger = anchor.current;
    if (!open || !panel || !trigger) return;

    const repaint = () => position(panel, trigger, dir === "rtl");
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        close();
      }
    };
    const outside = (event: PointerEvent) => {
      if (
        event.target instanceof Node &&
        !panel.contains(event.target) &&
        !trigger.contains(event.target)
      ) {
        close();
      }
    };
    const focusTarget = trigger.matches("button, a")
      ? trigger
      : trigger.querySelector<HTMLElement>("button, a");
    repaint();
    panel.focus({ preventScroll: true });
    window.addEventListener("resize", repaint);
    window.addEventListener("scroll", repaint, true);
    document.addEventListener("keydown", escape);
    document.addEventListener("pointerdown", outside);
    const observer =
      typeof ResizeObserver === "undefined" ? undefined : new ResizeObserver(repaint);
    observer?.observe(panel);

    return () => {
      observer?.disconnect();
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
      window.removeEventListener("scroll", repaint, true);
      window.removeEventListener("resize", repaint);
      focusTarget?.focus({ preventScroll: true });
    };
  }, [open, anchor, dir]);

  if (!open || typeof document === "undefined") return null;

  return createPortal(
    <div
      ref={ref}
      role="dialog"
      aria-label={label}
      dir={dir}
      tabIndex={-1}
      className="fixed z-drawer max-h-[calc(100dvh-1rem)] w-max max-w-[calc(100vw-1rem)] overflow-auto overscroll-contain rounded-lg border border-line bg-surface-raised text-ink shadow-lg focus:outline-none"
    >
      {children}
    </div>,
    document.body,
  );
}
