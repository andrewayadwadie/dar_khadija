import { LocaleProvider } from "@dar-khadija/ui";
import { render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ar from "../../../../../../packages/i18n/src/messages/ar.json";
import en from "../../../../../../packages/i18n/src/messages/en.json";
import { type CouponValues, emptyCoupon } from "./coupon-form";
import { CouponSummary } from "./CouponSummary";

// The year is written only when it is not this one.
beforeEach(() => void vi.useFakeTimers({ now: new Date("2026-03-20T10:00:00Z") }));
afterEach(() => void vi.useRealTimers());

const eid: CouponValues = {
  ...emptyCoupon(new Date()),
  value: "20",
  maxDiscount: "300",
  minSubtotal: "1000",
  startsAt: "2026-04-01T00:00",
  endsAt: "2026-04-05T23:59",
  usageLimit: "500",
};
const product = (id: number) => ({ id, nameAr: "عباية", nameEn: "Abaya", isDeleted: false });

function summary(values: Partial<CouponValues>, locale: "ar" | "en" = "ar") {
  const { unmount } = render(
    <NextIntlClientProvider locale={locale} messages={locale === "ar" ? ar : en}>
      <LocaleProvider locale={locale}>
        <CouponSummary values={{ ...eid, ...values }} />
      </LocaleProvider>
    </NextIntlClientProvider>,
  );
  const text = screen.getByTestId("coupon-summary").textContent;
  unmount();
  // Intl puts spaces that do not break between a number and its unit.
  return text?.replace(/\s/g, " ");
}

describe("reads the rules back", () => {
  it("for a percentage", () => {
    expect(summary({})).toBe(
      "خصم ٢٠٪ بحد أقصى ٣٠٠ ج.م على كل المنتجات، للطلبات من ١٬٠٠٠ ج.م، من ١ أبريل إلى ٥ أبريل، مرة واحدة لكل عميلة، وأول ٥٠٠ طلب فقط.",
    );
    expect(summary({}, "en")).toBe(
      "20% off, up to 300 EGP, on all products, for orders from 1,000 EGP, from 1 April to 5 April, once per customer, first 500 orders only.",
    );
  });

  it("for a fixed amount", () => {
    const fixed: Partial<CouponValues> = {
      type: "FixedAmount",
      value: "150",
      minSubtotal: "",
      minItems: "2",
      scope: "Products",
      products: [product(1), product(2), product(3)],
      excludedProducts: [product(4)],
      excludeSaleItems: true,
      endsAt: "",
      usageLimit: "",
      perCustomerLimit: "2",
    };
    expect(summary(fixed)).toBe(
      "خصم ١٥٠ ج.م على ٣ منتجات محددة، بدون المنتجات المخفضة، عند شراء قطعتين على الأقل، ابتداءً من ١ أبريل، مرتين لكل عميلة.",
    );
    expect(summary(fixed, "en")).toBe(
      "150 EGP off, on 3 chosen products, not on items already on sale, with at least 2 pieces, from 1 April, twice per customer.",
    );
  });

  it("for free shipping", () => {
    const free: Partial<CouponValues> = {
      type: "FreeShipping",
      value: "",
      scope: "Categories",
      categoryIds: [1, 2],
      excludedProducts: [product(4)],
      minSubtotal: "",
      firstOrderOnly: true,
      perCustomerLimit: "",
      isActive: false,
    };
    expect(summary(free)).toBe(
      "شحن مجاني عند شراء منتج من قسمين محددين، ما عدا منتجاً واحداً، لأول طلب فقط، من ١ أبريل إلى ٥ أبريل، لأي عدد من المرات لكل عميلة، وأول ٥٠٠ طلب فقط. الكوبون موقوف الآن.",
    );
    expect(summary(free, "en")).toBe(
      "Free shipping, with a product from 2 chosen categories, except one product, on a first order only, from 1 April to 5 April, any number of times per customer, first 500 orders only. The coupon is off for now.",
    );
    // On everything it needs no word about the products.
    expect(summary({ ...free, scope: "All", excludedProducts: [] }, "en")).toMatch(
      /^Free shipping, on a first order only,/,
    );
  });
});

it("gives the time when a day does not start or end at midnight", () => {
  expect(summary({ startsAt: "2026-04-01T09:00", endsAt: "2026-04-05T00:00" }, "en")).toContain(
    "from 1 April 9:00 am to 5 April 12:00 am",
  );
});

it("waits until the discount can be read, and leaves out what cannot", () => {
  expect(summary({ value: "" })).toBe("اكتبي قيمة الخصم لتظهر الخلاصة.");
  expect(summary({ value: "120" })).toBe("اكتبي قيمة الخصم لتظهر الخلاصة.");
  expect(summary({ minSubtotal: "x", scope: "Products" }, "en")).toBe(
    "20% off, up to 300 EGP, from 1 April to 5 April, once per customer, first 500 orders only.",
  );
});
