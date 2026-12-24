import type { CartCoupon } from "@/lib/shop/shopStore";

/** Her code pays the delivery, so nothing is missing for free shipping any more. */
export const paysShipping = (coupon: CartCoupon | null | undefined) =>
  coupon?.status === "APPLIED" && coupon.type === "FreeShipping";
