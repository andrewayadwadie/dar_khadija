import { expect, it } from "vitest";
import { fakeLine } from "@/lib/shop/fakeShopApi";
import { type Quote, seenQuote } from "./seenQuote";

const coupon: NonNullable<Quote["coupon"]> = {
  code: "EID20",
  title: null,
  description: null,
  type: "Percentage",
  value: 20,
  status: "APPLIED",
  problem: null,
  remaining: null,
  checkedAtCheckout: false,
};
const quote: Quote = {
  lines: [fakeLine(1, 2)],
  leftOut: [],
  itemsCount: 2,
  subtotal: 200,
  discount: 40,
  coupon,
  shipping: { fee: 50, deliveryDaysMin: 1, deliveryDaysMax: 3, isFree: false },
  total: 210,
  freeShipping: null,
  blockedBy: null,
  maxTotal: null,
};

it("sends back what the page showed, with the coupon that took something off", () =>
  expect(seenQuote(quote)).toEqual({
    lines: [{ variantId: 1, quantity: 2, unitPrice: 100 }],
    discount: 40,
    couponCode: "EID20",
    shippingFee: 50,
    total: 210,
  }));

it("names no coupon while it waits or when there is none", () => {
  const waiting: Quote = {
    ...quote,
    discount: 0,
    total: 250,
    coupon: { ...coupon, status: "WAITING", problem: "COUPON_EXPIRED" },
  };

  expect(seenQuote(waiting)).toMatchObject({ discount: 0, couponCode: null, total: 250 });
  expect(seenQuote({ ...waiting, coupon: null })?.couponCode).toBeNull();
});

it("has nothing to agree to before the delivery is known", () =>
  expect(seenQuote({ ...quote, shipping: null, total: null })).toBeUndefined());
