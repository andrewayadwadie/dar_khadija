import { type BrowserContext, expect, type Page } from "@playwright/test";
import type { components } from "../../packages/api-client/src/schema";
import { api } from "./catalog";
import { storefront } from "./customer";

type CreateCoupon = components["schemas"]["CreateCoupon"];

const HOUR = 3_600_000;
let made = 0;

/**
 * Makes a coupon as the Owner and gives its code back: 20% off everything, unless told otherwise. The
 * code of a used coupon is never free again, so each call has a code of its own, which ends by itself.
 */
export async function makeCoupon(owner: Page, changes: Partial<CreateCoupon> = {}) {
  const code = `EID-${Date.now().toString(36)}${++made}`.toUpperCase();
  const coupon: CreateCoupon = {
    code,
    name: "Browser test",
    titleAr: "عرض العيد",
    titleEn: "Eid offer",
    type: "Percentage",
    value: 20,
    startsAt: new Date(Date.now() - HOUR).toISOString(),
    endsAt: new Date(Date.now() + HOUR).toISOString(),
    scope: "All",
    isActive: true,
    ...changes,
  };
  const saved = await api(owner, "POST", "/coupons", coupon);
  expect(saved.ok(), await saved.text()).toBe(true);
  return code;
}

/** Puts a code in this browser's bag without the screens. */
export async function putCode(context: BrowserContext, code: string) {
  const applied = await context.request.post(`${storefront}/api/v1/cart/coupon`, {
    data: { code },
  });
  expect(applied.ok(), await applied.text()).toBe(true);
}
