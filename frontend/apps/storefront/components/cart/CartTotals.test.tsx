import { render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { expect, it } from "vitest";
import ar from "../../../../packages/i18n/src/messages/ar.json";
import en from "../../../../packages/i18n/src/messages/en.json";
import { fakeCoupon } from "@/lib/shop/fakeShopApi";
import { CartTotals } from "./CartTotals";

type Totals = Parameters<typeof CartTotals>[0]["cart"];

function show(
  {
    subtotal,
    discount = 0,
    ...other
  }: Pick<Totals, "subtotal" | "shipping" | "freeShipping"> & Partial<Totals>,
  locale: "ar" | "en" = "ar",
) {
  const cart = { ...other, subtotal, discount, discountedSubtotal: subtotal - discount };
  return render(
    <NextIntlClientProvider
      locale={locale}
      messages={locale === "ar" ? ar : en}
      timeZone="Africa/Cairo"
    >
      <CartTotals cart={cart} busy={false} locale={locale} />
    </NextIntlClientProvider>,
  );
}

it("shows the starting fee and the amount remaining in Arabic", () => {
  show({
    subtotal: 1300,
    shipping: { from: 50, isFree: false },
    freeShipping: { threshold: 1500, remaining: 200 },
  });

  expect(screen.getByText("يبدأ من ٥٠ ج.م")).toBeVisible();
  expect(screen.getByRole("progressbar")).toHaveAttribute(
    "aria-valuetext",
    "أضيفي ٢٠٠ ج.م للشحن المجاني",
  );
});

it("shows free shipping in the summary when the threshold is reached", () => {
  show(
    {
      subtotal: 1500,
      shipping: { from: 50, isFree: true },
      freeShipping: { threshold: 1500, remaining: 0 },
    },
    "en",
  );

  expect(screen.getByText("Free")).toBeVisible();
  expect(screen.getByText("Your shipping is free")).toBeVisible();
  expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
});

it("leaves the fee to checkout when there are no active governorates", () => {
  show({ subtotal: 1300, shipping: { from: null, isFree: false }, freeShipping: null }, "en");

  expect(screen.getByText("Calculated at checkout")).toBeVisible();
  expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
});

it("displays a configured zero fee without treating it as missing", () => {
  show({ subtotal: 1300, shipping: { from: 0, isFree: false }, freeShipping: null }, "en");

  expect(screen.getByText("From 0 EGP")).toBeVisible();
  expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
});

/** The lines of the summary, as "label: value". */
const lines = () =>
  screen
    .getAllByRole("term")
    .map(
      ({ textContent, nextElementSibling }) => `${textContent}: ${nextElementSibling?.textContent}`,
    );

it("shows the discount with its code and what is left before shipping", () => {
  const eid = {
    subtotal: 1500,
    discount: 300,
    shipping: { from: 50, isFree: false },
    freeShipping: { threshold: 2000, remaining: 500 },
    coupon: fakeCoupon(),
  };
  show(eid);
  expect(lines()).toEqual([
    "المجموع الفرعي: ١٬٥٠٠ ج.م",
    "الخصم (EID20): −٣٠٠ ج.م",
    "المجموع بعد الخصم: ١٬٢٠٠ ج.م",
    "الشحن: يبدأ من ٥٠ ج.م",
  ]);
  expect(screen.getByText("EID20")).toHaveAttribute("dir", "ltr");
  expect(screen.getByText("−٣٠٠ ج.م")).toHaveClass("text-accent-text");
});

it("shows no discount while the code waits", () => {
  const coupon = fakeCoupon({ status: "WAITING", problem: "COUPON_EXPIRED" });
  show({ subtotal: 1500, shipping: null, freeShipping: null, coupon }, "en");
  expect(lines()).toEqual(["Subtotal: 1,500 EGP"]);
});

it("says that a free-shipping code pays the shipping, and asks for no more pounds", () => {
  const coupon = fakeCoupon({ type: "FreeShipping", value: null });
  show(
    {
      subtotal: 1300,
      shipping: { from: 50, isFree: true },
      freeShipping: { threshold: 1500, remaining: 200 },
      coupon,
    },
    "en",
  );
  expect(lines()).toEqual(["Subtotal: 1,300 EGP", "Shipping: Free shipping"]);
  expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
});
