import { type MouseEvent, useEffect, useRef } from "react";

/**
 * Props for a native modal <dialog>: the browser traps the focus, closes it with Escape and
 * gives focus back.
 */
export function useDialog(open: boolean, onClose: () => void) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (open && !dialog?.open) dialog?.showModal();
    if (!open && dialog?.open) dialog.close();
  }, [open]);

  return {
    ref,
    onClose,
    // Only the area outside the panel belongs to the dialog itself.
    onClick: (event: MouseEvent<HTMLDialogElement>) => {
      if (event.target === event.currentTarget) onClose();
    },
  };
}
