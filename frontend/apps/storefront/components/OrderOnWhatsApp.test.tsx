import { render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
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
  render(<OrderOnWhatsApp phone="+201012345678" />);

  expect(screen.queryAllByRole("link", { name: "اطلبي على واتساب" })).toHaveLength(shown ? 1 : 0);
});
