import { render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { expect, it } from "vitest";
import ar from "../../../../packages/i18n/src/messages/ar.json";
import en from "../../../../packages/i18n/src/messages/en.json";
import { CartTotals } from "./CartTotals";

function show(cart: Parameters<typeof CartTotals>[0]["cart"], locale: "ar" | "en" = "ar") {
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
