"use client";

import type { ReactNode } from "react";
import { cx } from "../cx";
import { useDialog } from "../use-dialog";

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
  const dialog = useDialog(open, onClose);

  return (
    <dialog
      {...dialog}
      aria-label={label}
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
