import { render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { expect, it, vi } from "vitest";
import { ShopWhatsApp } from "@/components/ShopWhatsApp";
import messages from "../../../../../packages/i18n/src/messages/ar.json";
import PageError from "./error";

const { tellProblem } = vi.hoisted(() => ({ tellProblem: vi.fn() }));
vi.mock("@/lib/problems", () => ({ tellProblem }));

const error = new Error("price is undefined");
const open = (phone: string | null) =>
  render(
    <NextIntlClientProvider locale="ar" messages={messages}>
      <ShopWhatsApp phone={phone}>
        <PageError error={error} retry={vi.fn()} />
      </ShopWhatsApp>
    </NextIntlClientProvider>,
  );

it("leads to the shop's WhatsApp and reports the error, without showing it", () => {
  open("+201001234567");

  const link = screen.getByRole("link", { name: "تحدّثي معنا على واتساب" });
  const address = new URL((link as HTMLAnchorElement).href);
  expect(address.pathname).toBe("/201001234567");
  expect(address.searchParams.get("text")).toBe("مرحباً دار خديجة، ظهر لي خطأ في الموقع.");
  expect(screen.getByText(/أو اكتبي لنا على واتساب/)).toBeVisible();
  expect(screen.queryByText(/price/)).toBeNull();
  expect(tellProblem).toHaveBeenCalledExactlyOnceWith("Page", error);
});

it("does not name WhatsApp when the shop has given no number", () => {
  open(null);
  expect(screen.queryByText(/واتساب/)).toBeNull();
  expect(screen.getAllByRole("link")).toHaveLength(1);
});
