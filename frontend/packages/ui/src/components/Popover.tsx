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
const focusable = "a[href], button, input, select, textarea, [tabindex]";

/** The panel's tab stops in order; a radio group counts once, at its checked radio or its first. */
function tabStops(panel: HTMLElement) {
  const groups = new Set<string>();
  return [...panel.querySelectorAll<HTMLElement>(focusable)].filter((element) => {
    if (
      element.tabIndex < 0 ||
      element.matches(":disabled") ||
      element.closest("[hidden], [inert]")
    )
      return false;
    if (!(element instanceof HTMLInputElement) || element.type !== "radio" || !element.name)
      return true;
    if (groups.has(element.name)) return false;
    const checked = panel.querySelector<HTMLInputElement>(
      `input[type="radio"][name="${CSS.escape(element.name)}"]:checked`,
    );
    if (checked && checked !== element) return false;
    groups.add(element.name);
    return true;
  });
}

/** Whether focus sits on this stop, counting any radio of the same group. */
function isAt(stop: HTMLElement | undefined, active: Element | null) {
  if (!stop || !active) return false;
  if (stop === active) return true;
  return (
    stop instanceof HTMLInputElement &&
    stop.type === "radio" &&
    active instanceof HTMLInputElement &&
    active.type === "radio" &&
    active.name === stop.name &&
    active.form === stop.form
  );
}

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
    const keys = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        close();
        return;
      }
      if (event.key !== "Tab") return;
      // Tab goes round the panel: it sits at the end of the page, so leaving it loses her place.
      const stops = tabStops(panel);
      const active = document.activeElement;
      const first = stops[0];
      const last = stops.at(-1);
      if (!first || !last) {
        event.preventDefault();
        panel.focus({ preventScroll: true });
      } else if (!panel.contains(active)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      } else if (event.shiftKey && (active === panel || isAt(first, active))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && isAt(last, active)) {
        event.preventDefault();
        first.focus();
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
    document.addEventListener("keydown", keys);
    document.addEventListener("pointerdown", outside);
    const observer =
      typeof ResizeObserver === "undefined" ? undefined : new ResizeObserver(repaint);
    observer?.observe(panel);

    return () => {
      observer?.disconnect();
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", keys);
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
      aria-modal="true"
      aria-label={label}
      dir={dir}
      tabIndex={-1}
      className="fixed z-drawer max-h-[calc(100dvh-1rem)] w-[max-content] max-w-[calc(100vw-1rem)] overflow-auto overscroll-contain rounded-lg border border-line bg-surface-raised text-ink shadow-lg focus:outline-none"
    >
      {children}
    </div>,
    document.body,
  );
}
