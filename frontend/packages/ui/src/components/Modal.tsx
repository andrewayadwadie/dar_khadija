"use client";

import { type ReactNode, useId } from "react";
import { useLocale } from "../locale/LocaleProvider";
import { useDialog } from "../use-dialog";
import { IconButton } from "./IconButton";

export interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  /** The buttons, the main one first. */
  footer?: ReactNode;
}

export function Modal({ open, onClose, title, children, footer }: ModalProps) {
  const { t } = useLocale();
  const titleId = useId();
  const dialog = useDialog(open, onClose);

  return (
    <dialog
      {...dialog}
      aria-labelledby={titleId}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-130 overflow-visible rounded-lg bg-surface-raised text-ink opacity-0 shadow-xl transition-[opacity,scale,display,overlay] transition-discrete duration-drawer ease-out open:opacity-100 motion-safe:scale-96 motion-safe:open:scale-100 starting:open:opacity-0 motion-safe:starting:open:scale-96"
    >
      <div className="flex max-h-[inherit] flex-col gap-4 overflow-y-auto overscroll-contain p-6">
        <div className="flex items-start justify-between gap-4">
          <h2 id={titleId} className="font-display text-heading-3 text-ink-heading">
            {title}
          </h2>
          <IconButton icon="close" size="sm" label={t("close")} onClick={onClose} />
        </div>
        <div>{children}</div>
        {footer && <div className="flex flex-wrap gap-3">{footer}</div>}
      </div>
    </dialog>
  );
}
