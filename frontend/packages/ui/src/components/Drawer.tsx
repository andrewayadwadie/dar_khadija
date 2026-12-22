"use client";

import type { ReactNode } from "react";
import { cx } from "../cx";
import { useDialog } from "../use-dialog";

export interface DrawerProps {
  open: boolean;
  onClose: () => void;
  /** Read out when it opens. */
  label: string;
  side?: "start" | "end" | "bottom";
  className?: string;
  children: ReactNode;
}

const sides = {
  start: "me-auto [--off:-100%] rtl:[--off:100%]",
  end: "ms-auto [--off:100%] rtl:[--off:-100%]",
};

/**
 * A native modal dialog: the browser traps the focus, closes it with Escape and gives focus back.
 * It slides in; under reduced motion it only fades.
 */
export function Drawer({ open, onClose, label, side = "end", className, children }: DrawerProps) {
  const dialog = useDialog(open, onClose);
  const bottom = side === "bottom";

  return (
    <dialog
      {...dialog}
      aria-label={label}
      className={cx(
        "w-full bg-surface-raised text-ink shadow-xl transition-[opacity,translate,display,overlay] transition-discrete duration-drawer ease-out motion-reduce:opacity-0 motion-reduce:duration-fast motion-reduce:open:opacity-100 motion-reduce:starting:open:opacity-0",
        bottom
          ? "inset-x-0 top-auto bottom-0 mx-auto mt-auto max-h-[85dvh] max-w-drawer motion-safe:translate-y-full rounded-t-lg pb-[env(safe-area-inset-bottom)] motion-safe:open:translate-y-0 motion-safe:starting:open:translate-y-full"
          : cx(
              "my-0 h-dvh max-h-none max-w-drawer motion-safe:translate-x-(--off) motion-safe:open:translate-x-0 motion-safe:starting:open:translate-x-(--off)",
              sides[side],
            ),
        className,
      )}
    >
      {bottom && (
        <span
          aria-hidden
          data-sheet-handle
          className="mx-auto mt-3 mb-1 block h-1 w-10 rounded-pill bg-line-strong"
        />
      )}
      <div
        className={cx(
          "flex flex-col overflow-y-auto overscroll-contain",
          bottom ? "max-h-[calc(85dvh-2rem-env(safe-area-inset-bottom))]" : "h-full",
        )}
      >
        {children}
      </div>
    </dialog>
  );
}
