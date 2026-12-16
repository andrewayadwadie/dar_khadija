"use client";

import { ApiError } from "@dar-khadija/api-client";
import { useTranslations } from "next-intl";

/** What to tell the admin about a failed call. Unknown codes get a general message. */
export function useErrorText() {
  const t = useTranslations("dashboard.errors");

  return (error: unknown) => {
    const code = errorCode(error) as Parameters<typeof t>[0];
    return t(t.has(code) ? code : "UNEXPECTED_ERROR");
  };
}

export const errorCode = (error: unknown) =>
  error instanceof ApiError ? error.code : "UNEXPECTED_ERROR";
