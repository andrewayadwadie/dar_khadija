"use client";

import { useEffect, useEffectEvent, useState } from "react";
import { AlertPanel, type AlertProps } from "./Alert";

export interface ToastProps extends Omit<AlertProps, "onClose" | "className"> {
  open: boolean;
  onClose: () => void;
  /** Milliseconds until it closes itself. It waits while the pointer or the focus is on it. */
  duration?: number;
}

/** An Alert that appears over the page. Keep it rendered and switch `open`. */
export function Toast({ open, onClose, duration = 5000, ...alert }: ToastProps) {
  const [held, setHeld] = useState(false);
  const close = useEffectEvent(onClose);

  useEffect(() => {
    if (!open || held) return;
    const timer = setTimeout(close, duration);
    return () => clearTimeout(timer);
  }, [open, held, duration]);

  return (
    // Always in the page: screen readers only read out changes in a region they already know.
    <div
      role="status"
      onMouseEnter={() => setHeld(true)}
      onMouseLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={() => setHeld(false)}
      className="fixed inset-x-4 bottom-4 z-toast mx-auto w-fit max-w-drawer"
    >
      {open && (
        <AlertPanel
          {...alert}
          onClose={onClose}
          className="shadow-lg transition duration-drawer ease-out starting:opacity-0 motion-safe:starting:translate-y-4"
        />
      )}
    </div>
  );
}
