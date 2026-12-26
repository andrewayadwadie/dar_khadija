import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { WhatsAppButton } from "./WhatsAppButton";

it("opens a chat with the greeting ready to be sent", () => {
  render(<WhatsAppButton phone="+201012345678" text="مرحباً دار خديجة، لديّ استفسار." />);

  const link = screen.getByRole("link", { name: "اطلبي على واتساب" });
  const address = new URL(link.getAttribute("href") ?? "");
  expect(address.origin + address.pathname).toBe("https://wa.me/201012345678");
  expect(address.searchParams.get("text")).toBe("مرحباً دار خديجة، لديّ استفسار.");
});

it("opens an empty chat without a text, in English too", () => {
  render(<WhatsAppButton phone="+201012345678" locale="en" />);

  expect(screen.getByRole("link", { name: "Order on WhatsApp" })).toHaveAttribute(
    "href",
    "https://wa.me/201012345678",
  );
});
