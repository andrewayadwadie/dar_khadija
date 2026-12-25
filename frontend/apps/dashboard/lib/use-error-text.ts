"use client";

import { ApiError } from "@dar-khadija/api-client";
import { useTranslations } from "next-intl";

/** What to tell the admin about a failed call. Unknown codes get a general message. */
export function useErrorText() {
  const textOf = useCodeText();
  return (error: unknown) => textOf(errorCode(error));
}

/** The same for a code on its own, such as the reason why one of many was skipped. */
export function useCodeText() {
  const t = useTranslations("dashboard.errors");

  return (code: string) => {
    const known = code as Parameters<typeof t>[0];
    return t(t.has(known) ? known : "UNEXPECTED_ERROR");
  };
}

export const errorCode = (error: unknown) =>
  error instanceof ApiError ? error.code : "UNEXPECTED_ERROR";
