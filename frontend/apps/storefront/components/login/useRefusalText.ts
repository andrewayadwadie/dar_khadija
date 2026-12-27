import { ApiError } from "@dar-khadija/api-client";
import { formatNumber, type Locale } from "@dar-khadija/i18n";
import { useTranslations } from "next-intl";

const texts = {
  PHONE_INVALID: "phone",
  PHONE_NOT_EGYPTIAN: "phone",
  OTP_COOLDOWN: "wait",
  OTP_RATE_LIMITED: "wait",
  RATE_LIMITED: "wait",
  OTP_BUSY: "busy",
  OTP_PROVIDER_FAILED: "provider",
  OTP_INVALID: "wrongCode",
  OTP_EXPIRED: "expired",
  OTP_LOCKED: "locked",
  CUSTOMER_BLOCKED: "blocked",
  REGISTRATION_EXPIRED: "registrationExpired",
  PHONE_TAKEN: "taken",
  ORDER_OPEN: "orderOpen",
} as const;

export const isRefusal = (error: unknown, ...codes: (keyof typeof texts | FormCode)[]) =>
  error instanceof ApiError && (codes as string[]).includes(error.code);

/** Refusals that the form or the page itself explains, most of them at their field. */
type FormCode =
  | "AGE_TOO_YOUNG"
  | "TERMS_REQUIRED"
  | "VALIDATION_FAILED"
  | "ADDRESS_LIMIT"
  | "ADDRESS_NOT_FOUND"
  | "GOVERNORATE_NOT_SERVED"
  | "ORDER_NOT_FOUND"
  | "ORDER_NOT_CANCELLABLE"
  | "VARIANT_IN_STOCK"
  | "VARIANT_NOT_FOUND"
  | "ALERT_LIMIT";

/** Says why a call was refused, and how long to wait or how many tries are left. */
export function useRefusalText(locale: Locale) {
  const t = useTranslations("storefront.login.errors");
  return (error: unknown) => {
    const refusal = error instanceof ApiError ? error : undefined;
    const text = texts[refusal?.code as keyof typeof texts] ?? "failed";
    const count =
      text === "wait"
        ? Math.ceil((refusal?.retryAfterSeconds ?? 60) / 60)
        : (refusal?.attemptsLeft ?? 0);
    return t(text, { count, shown: formatNumber(count, locale) });
  };
}
