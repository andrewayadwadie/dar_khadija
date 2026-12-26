import { render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import ar from "../../../packages/i18n/src/messages/ar.json";
import en from "../../../packages/i18n/src/messages/en.json";
import { OrderOnWhatsApp } from "./OrderOnWhatsApp";

const path = vi.hoisted(() => ({ current: "/ar" }));
vi.mock("next/navigation", () => ({ usePathname: () => path.current }));

it.each([
  ["/ar", true],
  ["/en/p/checkout-dress", true],
  ["/ar/checkouts", true],
  ["/ar/checkout", false],
  ["/en/checkout/done", false],
])("on %s the button is there: %s", (pathname, shown) => {
  path.current = pathname;
  render(<OrderOnWhatsApp phone="+201012345678" greeting="مرحباً" />);

  expect(screen.queryAllByRole("link", { name: "اطلبي على واتساب" })).toHaveLength(shown ? 1 : 0);
});

it.each([
  ["ar", ar, "مرحباً دار خديجة، لديّ استفسار."],
  ["en", en, "Hello Dar Khadija, I have a question."],
])("opens the chat with a greeting in the language of the page: %s", (locale, messages, text) => {
  path.current = `/${locale}`;
  render(<OrderOnWhatsApp phone="+201012345678" greeting={messages.storefront.contact.greeting} />);

  const address = new URL(screen.getByRole("link").getAttribute("href") ?? "");
  expect(address.searchParams.get("text")).toBe(text);
});
