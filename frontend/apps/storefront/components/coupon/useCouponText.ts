import type { Locale } from "@dar-khadija/i18n";
import { useLocale } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import type { CouponProblem, CouponRefusal } from "@/lib/shop/shopStore";

/** Every reason of the API has its words here, or this does not compile (SC-004). */
const reasons = {
  COUPON_INVALID: "invalid",
  COUPON_NOT_STARTED: "notStarted",
  COUPON_EXPIRED: "expired",
  COUPON_USED_UP: "usedUp",
  COUPON_NOT_APPLICABLE: "notApplicable",
  COUPON_MIN_SUBTOTAL: "minSubtotal",
  COUPON_MIN_ITEMS: "minItems",
  COUPON_DELIVERY_FREE: "deliveryFree",
  COUPON_NOT_FOR_YOU: "notForYou",
  COUPON_FIRST_ORDER_ONLY: "firstOrderOnly",
  COUPON_CUSTOMER_LIMIT: "customerLimit",
  RATE_LIMITED: "tooManyTries",
} as const satisfies Record<CouponProblem | "RATE_LIMITED", string>;

const isKnown = (problem: string): problem is keyof typeof reasons => problem in reasons;

/** Whether an answer of the API is about her code. */
export const isAboutCoupon = (code: string | undefined): code is CouponProblem =>
  code !== undefined && code !== "RATE_LIMITED" && isKnown(code);

/** Why a code gives nothing, in words: the same for a refused code and for one that waits in the bag. */
export function useCouponText(locale: Locale) {
  const t = useTranslations("storefront.cart");
  const { money, num } = useLocale(locale);

  return ({ problem, remaining }: CouponRefusal) => {
    if (!isKnown(problem)) return t("changeFailed");
    const missing = remaining ?? 0;
    return t(`coupon.reasons.${reasons[problem]}`, {
      amount: money(missing),
      count: missing,
      shown: num(missing),
    });
  };
}
