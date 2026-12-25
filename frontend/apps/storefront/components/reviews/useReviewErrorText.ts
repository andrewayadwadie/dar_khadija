import { ApiError } from "@dar-khadija/api-client";
import { formatNumber, type Locale } from "@dar-khadija/i18n";
import { useTranslations } from "next-intl";

/** What she can mend herself is said at its field, the rest above the buttons. */
export interface ReviewRefusal {
  field?: "stars" | "comment";
  text: string;
}

const HOUR = 3600;

/** Says why her rating was not sent. An unknown reason is a lost connection to her. */
export function useReviewErrorText(locale: Locale) {
  const t = useTranslations("storefront.rate.errors");

  return (error: unknown): ReviewRefusal => {
    const { code, retryAfterSeconds = 60 } = error instanceof ApiError ? error : {};
    switch (code) {
      case "REVIEW_COMMENT_HAS_LINK":
        return { field: "comment", text: t("link") };
      // The form sends only 1 to 5 stars, so it is the text.
      case "VALIDATION_FAILED":
        return { field: "comment", text: t("tooLong") };
      case "PRODUCT_NOT_FOUND":
        return { text: t("gone") };
      case "RATE_LIMITED": {
        const seconds = retryAfterSeconds ?? 60;
        const minutes = Math.ceil(seconds / 60);
        const inHours = minutes >= 60;
        const count = inHours ? Math.ceil(seconds / HOUR) : minutes;
        const values = { count, shown: formatNumber(count, locale) };
        return { text: inHours ? t("waitHours", values) : t("waitMinutes", values) };
      }
      default:
        return { text: t("failed") };
    }
  };
}
