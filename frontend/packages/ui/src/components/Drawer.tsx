"use client";

import { type ReactNode, useEffect, useRef } from "react";
import { cx } from "../cx";

export interface DrawerProps {
  open: boolean;
  onClose: () => void;
  /** Read out when it opens. */
  label: string;
  side?: "start" | "end";
  className?: string;
  children: ReactNode;
}

const sides = {
  start: "me-auto [--off:-100%] rtl:[--off:100%]",
  end: "ms-auto [--off:100%] rtl:[--off:-100%]",
};

/** A native modal dialog: the browser traps the focus, closes it with Escape and gives focus back. */
export function Drawer({ open, onClose, label, side = "end", className, children }: DrawerProps) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (open && !dialog?.open) dialog?.showModal();
    if (!open && dialog?.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-label={label}
      onClose={onClose}
      // Only the area outside the panel belongs to the dialog itself.
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      className={cx(
        "my-0 h-dvh max-h-none w-full max-w-drawer bg-surface-raised text-ink shadow-xl",
        "translate-x-(--off) transition-[translate,display,overlay] transition-discrete duration-drawer ease-out",
        "open:translate-x-0 starting:open:translate-x-(--off) motion-reduce:transition-none",
        sides[side],
        className,
      )}
    >
      <div className="flex h-full flex-col overflow-y-auto overscroll-contain">{children}</div>
    </dialog>
  );
}
