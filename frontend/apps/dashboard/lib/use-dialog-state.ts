"use client";

import { useState } from "react";

/** What a dialog needs to know about itself. */
export interface OpenDialog {
  open: boolean;
  close: () => void;
}

/**
 * One dialog and what it is about. The subject stays while the dialog closes, so its content does
 * not disappear early. Use "visit" as its key: each opening then starts with an empty form.
 */
export function useDialogState<Subject>() {
  const [state, setState] = useState<{ subject: Subject; open: boolean; visit: number }>();

  return {
    subject: state?.subject,
    open: state?.open ?? false,
    visit: state?.visit ?? 0,
    show: (subject: Subject) =>
      setState((last) => ({ subject, open: true, visit: (last?.visit ?? 0) + 1 })),
    close: () => setState((last) => last && { ...last, open: false }),
  };
}
