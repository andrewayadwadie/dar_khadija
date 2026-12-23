import { render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { expect, it } from "vitest";
import ar from "../../../../packages/i18n/src/messages/ar.json";
import en from "../../../../packages/i18n/src/messages/en.json";
import { OrdersEmpty } from "./OrdersEmpty";

it.each([
  ["ar", "لا توجد طلبات بعد", "تصفّحي الجديد"],
  ["en", "No orders yet", "See what’s new"],
] as const)("leads to the shop while she has no orders: %s", (locale, title, link) => {
  render(
    <NextIntlClientProvider locale={locale} messages={{ ar, en }[locale]}>
      <OrdersEmpty locale={locale} />
    </NextIntlClientProvider>,
  );
  expect(screen.getByRole("heading", { level: 2, name: title })).toBeInTheDocument();
  expect(screen.getByRole("link", { name: link })).toHaveAttribute("href", `/${locale}/new`);
});
