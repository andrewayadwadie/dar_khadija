import { ApiError } from "@dar-khadija/api-client";
import { formatNumber, type Locale } from "@dar-khadija/i18n";
import { useTranslations } from "next-intl";
import { NotTicked } from "./useHumanCheck";

/** In the order they stand in the form. */
export const contactFields = ["name", "phone", "type", "orderNumber", "message"] as const;
export type ContactField = (typeof contactFields)[number];

/** What she can mend herself is said at its field, the rest above the button. */
export interface ContactRefusal {
  fields?: Partial<Record<ContactField, string>>;
  text?: string;
}

/** Says why her message was not sent (014 US1). An unknown reason is a lost connection to her. */
export function useContactErrorText(locale: Locale) {
  const t = useTranslations("storefront.contact.form.errors");

  return (error: unknown): ContactRefusal => {
    if (error instanceof NotTicked) return { text: t("notTicked") };
    const { code, errors, retryAfterSeconds } = error instanceof ApiError ? error : {};
    switch (code) {
      case "PHONE_INVALID":
        return { fields: { phone: t("phone") } };
      // The form counts as the server does, so this is a text that changed on its way.
      case "VALIDATION_FAILED": {
        const fields = {
          ...(errors?.name && { name: t("nameTooLong") }),
          ...(errors?.type && { type: t("noTopic") }),
          ...(errors?.orderNumber && { orderNumber: t("orderNumberTooLong") }),
          ...(errors?.message && { message: t("messageTooLong") }),
        };
        return Object.keys(fields).length > 0 ? { fields } : { text: t("failed") };
      }
      // The longest wait is an hour, so it is always said in minutes.
      case "RATE_LIMITED": {
        const count = Math.ceil((retryAfterSeconds ?? 60) / 60);
        return { text: t("wait", { count, shown: formatNumber(count, locale) }) };
      }
      case "CAPTCHA_FAILED":
        return { text: t("checkFailed") };
      default:
        return { text: t("failed") };
    }
  };
}
