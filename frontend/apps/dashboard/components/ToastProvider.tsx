"use client";

import { Toast, type ToastProps } from "@dar-khadija/ui";
import { createContext, type ReactNode, useCallback, useContext, useState } from "react";

type Show = (tone: NonNullable<ToastProps["tone"]>, text: string) => void;

const ToastContext = createContext<Show | null>(null);

/** One message at a time, over any page. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<{ tone: ToastProps["tone"]; text: string; open: boolean }>();
  const show = useCallback<Show>((tone, text) => setToast({ tone, text, open: true }), []);

  return (
    <ToastContext value={show}>
      {children}
      <Toast
        open={toast?.open ?? false}
        tone={toast?.tone}
        onClose={() => setToast((current) => current && { ...current, open: false })}
      >
        {toast?.text}
      </Toast>
    </ToastContext>
  );
}

export function useToast() {
  const show = useContext(ToastContext);
  if (!show) throw new Error("Wrap the app in <ToastProvider> to show messages.");
  return show;
}
