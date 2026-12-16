"use client";

import { Alert } from "@dar-khadija/ui";
import { useErrorText } from "@/lib/use-error-text";

/** Above a form whose call failed. */
export function FormError({ error }: { error: unknown }) {
  const errorText = useErrorText();
  return error ? <Alert tone="danger">{errorText(error)}</Alert> : null;
}
